import {
  readLimitedBody,
  readLimitedResponse,
} from "../server/http/read-limited-body.js";
import {
  isValidSolanaAddress,
  isValidSolanaSignature,
} from "../shared/wallet/address.js";

const UPSTREAM_RPC = "https://api.mainnet-beta.solana.com";
const MAX_BODY_BYTES = 4096;
const MAX_UPSTREAM_BYTES = 262144;
const UPSTREAM_TIMEOUT_MS = 8000;
const DEFAULT_SIGNATURE_LIMIT = 15;

const ALLOWED_METHODS = new Set([
  "getTokenSupply",
  "getBalance",
  "getTokenAccountBalance",
  "getAccountInfo",
  "getSlot",
  "getSignaturesForAddress",
  "getTransaction",
]);

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params: unknown[];
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function rpcError(
  id: JsonRpcId,
  status: number,
  code: number,
  message: string,
): Response {
  return jsonResponse(
    { jsonrpc: "2.0", error: { code, message }, id },
    status,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPubkey(value: unknown): value is string {
  return typeof value === "string" && isValidSolanaAddress(value);
}

function isSignature(value: unknown): value is string {
  return typeof value === "string" && isValidSolanaSignature(value);
}

function isCommitment(value: unknown): boolean {
  return value === "processed" || value === "confirmed" || value === "finalized";
}

function isJsonRpcId(value: unknown): value is JsonRpcId {
  return (
    value === null ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function optionalCommitmentConfig(
  value: unknown,
  allowedKeys: ReadonlySet<string>,
): Record<string, unknown> | null {
  if (value === undefined) return {};
  if (!isPlainObject(value) || !hasOnlyKeys(value, allowedKeys)) return null;

  const config: Record<string, unknown> = {};
  if ("commitment" in value) {
    if (!isCommitment(value.commitment)) return null;
    config.commitment = value.commitment;
  }
  if ("minContextSlot" in value) {
    if (
      typeof value.minContextSlot !== "number" ||
      !Number.isInteger(value.minContextSlot) ||
      value.minContextSlot < 0
    ) {
      return null;
    }
    config.minContextSlot = value.minContextSlot;
  }
  return config;
}

function sanitizeParams(method: string, params: unknown[]): unknown[] | null {
  switch (method) {
    case "getSlot": {
      if (params.length === 0) return [];
      if (params.length !== 1) return null;
      const config = optionalCommitmentConfig(
        params[0],
        new Set(["commitment", "minContextSlot"]),
      );
      return config ? [config] : null;
    }
    case "getBalance":
    case "getTokenSupply":
    case "getTokenAccountBalance": {
      if (params.length < 1 || params.length > 2 || !isPubkey(params[0])) {
        return null;
      }
      if (params.length === 1) return [params[0]];
      const config = optionalCommitmentConfig(
        params[1],
        new Set(["commitment", "minContextSlot"]),
      );
      return config ? [params[0], config] : null;
    }
    case "getAccountInfo": {
      if (params.length < 1 || params.length > 2 || !isPubkey(params[0])) {
        return null;
      }
      if (params.length === 1) return [params[0]];
      if (!isPlainObject(params[1])) return null;
      const allowed = new Set(["commitment", "encoding", "minContextSlot"]);
      if (!hasOnlyKeys(params[1], allowed)) return null;
      const config = optionalCommitmentConfig(params[1], allowed);
      if (!config) return null;
      if ("encoding" in params[1]) {
        if (
          params[1].encoding !== "base64" &&
          params[1].encoding !== "base58" &&
          params[1].encoding !== "jsonParsed"
        ) {
          return null;
        }
        config.encoding = params[1].encoding;
      }
      return [params[0], config];
    }
    case "getSignaturesForAddress": {
      if (params.length < 1 || params.length > 2 || !isPubkey(params[0])) {
        return null;
      }
      if (params.length === 1) {
        return [params[0], { limit: DEFAULT_SIGNATURE_LIMIT }];
      }
      if (!isPlainObject(params[1])) return null;
      const allowed = new Set([
        "commitment",
        "minContextSlot",
        "limit",
        "before",
        "until",
      ]);
      if (!hasOnlyKeys(params[1], allowed)) return null;
      const config = optionalCommitmentConfig(params[1], allowed);
      if (!config) return null;
      if ("limit" in params[1]) {
        if (
          typeof params[1].limit !== "number" ||
          !Number.isInteger(params[1].limit) ||
          params[1].limit < 1 ||
          params[1].limit > DEFAULT_SIGNATURE_LIMIT
        ) {
          return null;
        }
        config.limit = params[1].limit;
      } else {
        config.limit = DEFAULT_SIGNATURE_LIMIT;
      }
      if ("before" in params[1]) {
        if (!isSignature(params[1].before)) return null;
        config.before = params[1].before;
      }
      if ("until" in params[1]) {
        if (!isSignature(params[1].until)) return null;
        config.until = params[1].until;
      }
      return [params[0], config];
    }
    case "getTransaction": {
      if (params.length < 1 || params.length > 2 || !isSignature(params[0])) {
        return null;
      }
      if (params.length === 1) return [params[0]];
      if (!isPlainObject(params[1])) return null;
      const allowed = new Set([
        "commitment",
        "encoding",
        "maxSupportedTransactionVersion",
      ]);
      if (!hasOnlyKeys(params[1], allowed)) return null;
      const config: Record<string, unknown> = {};
      if ("commitment" in params[1]) {
        if (
          params[1].commitment !== "confirmed" &&
          params[1].commitment !== "finalized"
        ) {
          return null;
        }
        config.commitment = params[1].commitment;
      }
      if ("encoding" in params[1]) {
        if (
          params[1].encoding !== "json" &&
          params[1].encoding !== "jsonParsed" &&
          params[1].encoding !== "base64" &&
          params[1].encoding !== "base58"
        ) {
          return null;
        }
        config.encoding = params[1].encoding;
      }
      if ("maxSupportedTransactionVersion" in params[1]) {
        if (
          params[1].maxSupportedTransactionVersion !== 0 &&
          params[1].maxSupportedTransactionVersion !== 1
        ) {
          return null;
        }
        config.maxSupportedTransactionVersion =
          params[1].maxSupportedTransactionVersion;
      }
      return [params[0], config];
    }
    default:
      return null;
  }
}

function parseJsonRpc(body: unknown): JsonRpcRequest | null {
  if (!isPlainObject(body)) return null;
  if (body.jsonrpc !== "2.0") return null;
  if (typeof body.method !== "string" || body.method.length === 0) return null;
  if (!("id" in body) || !isJsonRpcId(body.id)) return null;
  if (!Array.isArray(body.params)) return null;
  return {
    jsonrpc: "2.0",
    id: body.id,
    method: body.method,
    params: body.params,
  };
}

function validateUpstreamResponse(
  value: unknown,
  expectedId: JsonRpcId,
): Record<string, unknown> | null {
  if (!isPlainObject(value)) return null;
  if (value.jsonrpc !== "2.0") return null;
  if (!("id" in value) || value.id !== expectedId) return null;

  const hasResult = "result" in value;
  const hasError = "error" in value;
  if (hasResult === hasError) return null;

  if (hasError) {
    if (!isPlainObject(value.error)) return null;
    if (
      typeof value.error.code !== "number" ||
      !Number.isFinite(value.error.code) ||
      typeof value.error.message !== "string"
    ) {
      return null;
    }
    return {
      jsonrpc: "2.0",
      id: expectedId,
      error: {
        code: value.error.code,
        message: value.error.message,
      },
    };
  }

  return {
    jsonrpc: "2.0",
    id: expectedId,
    result: value.result,
  };
}

function contentTypeIsJson(request: Request): boolean {
  const contentType = request.headers.get("content-type");
  if (!contentType) return false;
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

export function GET(): Response {
  return rpcError(null, 405, -32600, "Method not allowed");
}

export async function POST(request: Request): Promise<Response> {
  let requestId: JsonRpcId = null;

  try {
    if (!contentTypeIsJson(request)) {
      return rpcError(null, 415, -32600, "Content-Type must be application/json");
    }

    const declaredLength = request.headers.get("content-length");
    if (declaredLength !== null) {
      const length = Number(declaredLength);
      if (!Number.isInteger(length) || length < 0 || length > MAX_BODY_BYTES) {
        return rpcError(null, 413, -32600, "Request body is too large");
      }
    }

    const rawBody = await readLimitedBody(request, MAX_BODY_BYTES);
    if (rawBody === null) {
      return rpcError(null, 413, -32600, "Request body is too large");
    }
    if (rawBody.trim() === "") {
      return rpcError(null, 400, -32700, "Invalid JSON");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody) as unknown;
    } catch {
      return rpcError(null, 400, -32700, "Invalid JSON");
    }

    if (Array.isArray(parsed)) {
      return rpcError(null, 400, -32600, "Batch requests are not supported");
    }

    const rpcRequest = parseJsonRpc(parsed);
    if (!rpcRequest) {
      return rpcError(null, 400, -32600, "Invalid JSON-RPC request");
    }
    requestId = rpcRequest.id;

    if (!ALLOWED_METHODS.has(rpcRequest.method)) {
      return rpcError(
        rpcRequest.id,
        400,
        -32601,
        "Method is not allowed",
      );
    }

    const params = sanitizeParams(rpcRequest.method, rpcRequest.params);
    if (!params) {
      return rpcError(rpcRequest.id, 400, -32602, "Invalid method parameters");
    }

    const upstream = await fetch(UPSTREAM_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: rpcRequest.id,
        method: rpcRequest.method,
        params,
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const upstreamText = await readLimitedResponse(upstream, MAX_UPSTREAM_BYTES);
    if (upstreamText === null) {
      return rpcError(rpcRequest.id, 502, -32603, "Solana RPC unavailable");
    }

    let upstreamJson: unknown;
    try {
      upstreamJson = JSON.parse(upstreamText) as unknown;
    } catch {
      return rpcError(rpcRequest.id, 502, -32603, "Solana RPC unavailable");
    }

    if (!upstream.ok) {
      return rpcError(rpcRequest.id, 502, -32603, "Solana RPC unavailable");
    }

    const validated = validateUpstreamResponse(upstreamJson, rpcRequest.id);
    if (!validated) {
      return rpcError(rpcRequest.id, 502, -32603, "Solana RPC unavailable");
    }

    return jsonResponse(validated, 200);
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return rpcError(
      requestId,
      timedOut ? 504 : 502,
      -32603,
      timedOut ? "Solana RPC timed out" : "Solana RPC unavailable",
    );
  }
}
