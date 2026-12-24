import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { POST } from "../../api/rpc.js";

const MAX_BODY_BYTES = 4096;
const BODY_READ_TIMEOUT_MS = 8000;
const TOO_LARGE_BODY = JSON.stringify({
  jsonrpc: "2.0",
  error: { code: -32600, message: "Request body is too large" },
  id: null,
});
const TIMED_OUT_BODY = JSON.stringify({
  jsonrpc: "2.0",
  error: { code: -32600, message: "Request timed out" },
  id: null,
});

function requestPath(url: string | undefined): string {
  return url?.split("?")[0] ?? "";
}

function declaredContentLength(req: IncomingMessage): number | null {
  const raw = req.headers["content-length"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined) return null;
  const length = Number(value);
  return Number.isInteger(length) ? length : null;
}

function canWriteResponse(res: ServerResponse): boolean {
  return !res.headersSent && !res.writableEnded && !res.destroyed;
}

function terminateRequestConnection(
  req: IncomingMessage,
  res: ServerResponse,
): void {
  const socket = res.socket ?? req.socket;
  if (socket && !socket.destroyed) {
    socket.destroy();
    return;
  }
  if (!req.destroyed) req.destroy();
}

async function rejectAndClose(
  req: IncomingMessage,
  res: ServerResponse,
  statusCode: number,
  body: string,
): Promise<void> {
  req.pause();

  if (canWriteResponse(res)) {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Connection", "close");
    await new Promise<void>((resolve) => {
      res.end(body, () => {
        resolve();
      });
    });
  }

  terminateRequestConnection(req, res);
}

async function rejectTooLarge(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  await rejectAndClose(req, res, 413, TOO_LARGE_BODY);
}

async function rejectTimedOut(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  await rejectAndClose(req, res, 408, TIMED_OUT_BODY);
}

async function readBodyWithTimeout(
  req: IncomingMessage,
  maxBytes: number,
  timeoutMs: number,
): Promise<Buffer | null | "timeout"> {
  let timer: NodeJS.Timeout | undefined;
  const bodyPromise = readLimitedNodeBody(req, maxBytes).catch(() => null);
  try {
    return await Promise.race([
      bodyPromise,
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => {
          resolve("timeout");
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function readLimitedNodeBody(
  req: IncomingMessage,
  maxBytes: number,
): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let bytesRead = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    bytesRead += buf.byteLength;
    if (bytesRead > maxBytes) {
      chunks.length = 0;
      req.pause();
      return null;
    }
    chunks.push(buf);
  }

  return Buffer.concat(chunks);
}

function toHeaders(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      headers.set(key, value.join(", "));
    }
  }
  return headers;
}

async function handleRpc(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Cache-Control", "no-store");
    res.end("Method not allowed");
    return;
  }

  const declaredLength = declaredContentLength(req);
  if (declaredLength !== null && declaredLength > MAX_BODY_BYTES) {
    await rejectTooLarge(req, res);
    return;
  }

  const body = await readBodyWithTimeout(req, MAX_BODY_BYTES, BODY_READ_TIMEOUT_MS);
  if (body === "timeout") {
    await rejectTimedOut(req, res);
    return;
  }
  if (body === null) {
    await rejectTooLarge(req, res);
    return;
  }

  const request = new Request("http://127.0.0.1/rpc", {
    method: "POST",
    headers: toHeaders(req),
    body: new Uint8Array(body),
  });
  const response = await POST(request);
  if (!canWriteResponse(res)) return;
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}

function attachRpcMiddleware(middlewares: {
  use: (
    handler: (
      req: IncomingMessage,
      res: ServerResponse,
      next: () => void,
    ) => void,
  ) => void;
}): void {
  middlewares.use((req, res, next) => {
    const path = requestPath(req.url);
    if (path === "/api" || path.startsWith("/api/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify({ error: "API routes are not served by Vite" }));
      return;
    }
    if (path !== "/rpc") {
      next();
      return;
    }
    void handleRpc(req, res).catch(() => {
      if (!canWriteResponse(res)) return;
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Solana RPC unavailable" },
        id: null,
      }));
    });
  });
}

export function estrRpcDevPlugin(): Plugin {
  return {
    name: "estr-rpc-dev",
    configureServer(server) {
      attachRpcMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachRpcMiddleware(server.middlewares);
    },
  };
}
