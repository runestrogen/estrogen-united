import { GET, POST } from "../api/rpc.js";

const MINT = "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4";
const WALLET = "4hxgifgE65QDNTNLHB8PBXPYbnyDsyNkBDwdL4EJM1Mm";
const ATA = "Cpiu3ZE2Wd4xQW5BGEBubdomCbvc9i58LdBSuHQ7aH81";
const METADATA = "4znMhBo4sKWjndc3oxuzQNeWupmtfdgCmVHicL4XQLQE";
const SAMPLE_SIGNATURE =
  "1111111111111111111111111111111111111111111111111111111111111111";

interface JsonRpcErrorBody {
  jsonrpc?: string;
  id?: unknown;
  result?: unknown;
  error?: { code?: number; message?: string };
}

let passed = 0;
let failed = 0;

function assert(condition: unknown, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`PASS ${message}`);
    return;
  }
  failed += 1;
  console.error(`FAIL ${message}`);
}

async function callHandler(
  body: unknown,
  init: {
    contentType?: string | null;
    raw?: string;
    contentLength?: string;
  } = {},
): Promise<{ status: number; json: JsonRpcErrorBody | null; text: string }> {
  const headers = new Headers();
  if (init.contentType !== null) {
    headers.set("content-type", init.contentType ?? "application/json");
  }
  const payload = init.raw ?? JSON.stringify(body);
  if (init.contentLength) headers.set("content-length", init.contentLength);
  const response = await POST(
    new Request("http://localhost/api/rpc", {
      method: "POST",
      headers,
      body: payload,
    }),
  );
  const text = await response.text();
  let json: JsonRpcErrorBody | null = null;
  try {
    json = JSON.parse(text) as JsonRpcErrorBody;
  } catch {
    json = null;
  }
  return { status: response.status, json, text };
}

async function withMockedFetch<T>(
  mock: typeof fetch,
  run: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}

async function main(): Promise<void> {
  const getResponse = GET();
  const getBody = await getResponse.json() as JsonRpcErrorBody;
  assert(
    getResponse.status === 405 && getBody.error?.message === "Method not allowed",
    "rejects GET requests",
  );

  const allowed: Array<{ method: string; params: unknown[] }> = [
    { method: "getTokenSupply", params: [MINT] },
    { method: "getBalance", params: [WALLET] },
    { method: "getTokenAccountBalance", params: [ATA] },
    { method: "getAccountInfo", params: [METADATA, { encoding: "base64" }] },
    { method: "getSlot", params: [] },
    { method: "getSignaturesForAddress", params: [ATA, { limit: 15 }] },
  ];

  for (const item of allowed) {
    const response = await callHandler({
      jsonrpc: "2.0",
      id: item.method,
      method: item.method,
      params: item.params,
    });
    assert(
      response.status === 200 &&
        response.json?.id === item.method &&
        response.json.result !== undefined,
      `allows ${item.method}`,
    );
  }

  const signatures = await callHandler({
    jsonrpc: "2.0",
    id: "sigs",
    method: "getSignaturesForAddress",
    params: [ATA, { limit: 1 }],
  });
  const firstSignature = Array.isArray(signatures.json?.result)
    ? (signatures.json.result[0] as { signature?: string } | undefined)?.signature
    : undefined;
  const tx = await callHandler({
    jsonrpc: "2.0",
    id: "getTransaction",
    method: "getTransaction",
    params: [
      firstSignature ?? SAMPLE_SIGNATURE,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 },
    ],
  });
  assert(
    tx.status === 200 && tx.json?.id === "getTransaction" && "result" in (tx.json ?? {}),
    "allows getTransaction",
  );

  for (const method of [
    "sendTransaction",
    "simulateTransaction",
    "getHealth",
    "getLatestBlockhash",
    "requestAirdrop",
    "getProgramAccounts",
  ]) {
    const response = await callHandler({
      jsonrpc: "2.0",
      id: method,
      method,
      params: [],
    });
    assert(
      response.status === 400 &&
        response.json?.id === method &&
        response.json.error?.message === "Method is not allowed",
      `rejects ${method}`,
    );
  }

  const batch = await callHandler([
    { jsonrpc: "2.0", id: 1, method: "getSlot", params: [] },
  ]);
  assert(
    batch.status === 400 &&
      batch.json?.error?.message === "Batch requests are not supported",
    "rejects batch requests",
  );

  const invalidJson = await callHandler(null, { raw: "{not-json" });
  assert(
    invalidJson.status === 400 && invalidJson.json?.error?.message === "Invalid JSON",
    "rejects invalid JSON",
  );

  const missingType = await callHandler(
    { jsonrpc: "2.0", id: 1, method: "getSlot", params: [] },
    { contentType: null },
  );
  assert(missingType.status === 415, "rejects missing content type");

  const plainType = await callHandler(
    { jsonrpc: "2.0", id: 1, method: "getSlot", params: [] },
    { contentType: "text/plain" },
  );
  assert(plainType.status === 415, "rejects non-JSON content type");

  const missingVersion = await callHandler({
    id: 1,
    method: "getSlot",
    params: [],
  });
  assert(missingVersion.status === 400, "rejects missing jsonrpc version");

  const missingId = await callHandler({
    jsonrpc: "2.0",
    method: "getSlot",
    params: [],
  });
  assert(missingId.status === 400, "rejects missing request id");

  const missingMethod = await callHandler({
    jsonrpc: "2.0",
    id: 1,
    params: [],
  });
  assert(missingMethod.status === 400, "rejects missing method");

  const missingParams = await callHandler({
    jsonrpc: "2.0",
    id: 1,
    method: "getSlot",
  });
  assert(missingParams.status === 400, "rejects missing params");

  const badKey = await callHandler({
    jsonrpc: "2.0",
    id: "bad-key",
    method: "getBalance",
    params: ["not-a-key"],
  });
  assert(
    badKey.status === 400 && badKey.json?.id === "bad-key",
    "rejects invalid public key",
  );

  const undecodableKey = await callHandler({
    jsonrpc: "2.0",
    id: "undecodable-key",
    method: "getBalance",
    params: ["2".repeat(32)],
  });
  assert(
    undecodableKey.status === 400 && undecodableKey.json?.id === "undecodable-key",
    "rejects base58 public key that does not decode to 32 bytes",
  );

  const badSig = await callHandler({
    jsonrpc: "2.0",
    id: "bad-sig",
    method: "getTransaction",
    params: ["short"],
  });
  assert(
    badSig.status === 400 && badSig.json?.id === "bad-sig",
    "rejects invalid signature",
  );

  const undecodableSig = await callHandler({
    jsonrpc: "2.0",
    id: "undecodable-sig",
    method: "getTransaction",
    params: ["2".repeat(64)],
  });
  assert(
    undecodableSig.status === 400 && undecodableSig.json?.id === "undecodable-sig",
    "rejects base58 signature that does not decode to 64 bytes",
  );

  const oversized = await callHandler(null, {
    raw: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getSlot",
      params: [],
      pad: "A".repeat(5000),
    }),
  });
  assert(oversized.status === 413, "rejects oversized request body");

  await withMockedFetch(async (_input, init) => {
    const payload = JSON.parse(String(init?.body)) as {
      id: unknown;
      params: unknown[];
    };
    const config = payload.params[1] as { limit?: number } | undefined;
    return Response.json({
      jsonrpc: "2.0",
      id: payload.id,
      result: { limit: config?.limit ?? null },
    });
  }, async () => {
    const omitted = await callHandler({
      jsonrpc: "2.0",
      id: "omit-limit",
      method: "getSignaturesForAddress",
      params: [ATA],
    });
    assert(
      omitted.status === 200 &&
        (omitted.json?.result as { limit?: number } | undefined)?.limit === 15,
      "defaults omitted signature limit to 15",
    );

    const omittedInConfig = await callHandler({
      jsonrpc: "2.0",
      id: "omit-limit-config",
      method: "getSignaturesForAddress",
      params: [ATA, { commitment: "confirmed" }],
    });
    assert(
      omittedInConfig.status === 200 &&
        (omittedInConfig.json?.result as { limit?: number } | undefined)?.limit === 15,
      "defaults omitted signature limit inside config to 15",
    );

    const limit15 = await callHandler({
      jsonrpc: "2.0",
      id: "limit-15",
      method: "getSignaturesForAddress",
      params: [ATA, { limit: 15 }],
    });
    assert(
      limit15.status === 200 &&
        (limit15.json?.result as { limit?: number } | undefined)?.limit === 15,
      "accepts signature limit 15",
    );
  });

  const limit16 = await callHandler({
    jsonrpc: "2.0",
    id: "limit-16",
    method: "getSignaturesForAddress",
    params: [ATA, { limit: 16 }],
  });
  assert(
    limit16.status === 400 && limit16.json?.id === "limit-16",
    "rejects signature limit 16",
  );

  await withMockedFetch(async (_input, init) => {
    const keepAlive = setInterval(() => {}, 1000);
    try {
      await new Promise((_, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("missing abort signal"));
          return;
        }
        const fail = () => {
          const error = new Error("aborted");
          error.name = "TimeoutError";
          reject(error);
        };
        if (signal.aborted) {
          fail();
          return;
        }
        signal.addEventListener("abort", fail, { once: true });
      });
      return new Response("{}", { status: 200 });
    } finally {
      clearInterval(keepAlive);
    }
  }, async () => {
    const timedOut = await callHandler({
      jsonrpc: "2.0",
      id: "timeout-id",
      method: "getSlot",
      params: [],
    });
    assert(
      timedOut.status === 504 &&
        timedOut.json?.id === "timeout-id" &&
        timedOut.json.error?.message === "Solana RPC timed out",
      "times out slow upstream requests and preserves id",
    );
  });

  await withMockedFetch(async () => {
    return new Response("not-json", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }, async () => {
    const malformed = await callHandler({
      jsonrpc: "2.0",
      id: "malformed-id",
      method: "getSlot",
      params: [],
    });
    assert(
      malformed.status === 502 && malformed.json?.id === "malformed-id",
      "rejects malformed upstream responses",
    );
  });

  await withMockedFetch(async () => {
    return Response.json({
      jsonrpc: "2.0",
      id: "other-id",
      result: 1,
    });
  }, async () => {
    const mismatched = await callHandler({
      jsonrpc: "2.0",
      id: "expected-id",
      method: "getSlot",
      params: [],
    });
    assert(
      mismatched.status === 502 && mismatched.json?.id === "expected-id",
      "rejects mismatched upstream ids",
    );
  });

  await withMockedFetch(async () => {
    return new Response("A".repeat(262145), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }, async () => {
    const huge = await callHandler({
      jsonrpc: "2.0",
      id: "huge-id",
      method: "getSlot",
      params: [],
    });
    assert(
      huge.status === 502 && huge.json?.id === "huge-id",
      "rejects oversized upstream responses",
    );
  });

  await withMockedFetch(async (_input, init) => {
    const payload = JSON.parse(String(init?.body)) as {
      id: unknown;
      method: string;
      params: unknown[];
    };
    return Response.json({
      jsonrpc: "2.0",
      id: payload.id,
      result: { method: payload.method, params: payload.params },
    });
  }, async () => {
    const charset = await callHandler(
      { jsonrpc: "2.0", id: "charset", method: "getSlot", params: [] },
      { contentType: "application/json; charset=utf-8" },
    );
    assert(
      charset.status === 200 && charset.json?.id === "charset",
      "accepts JSON content type with charset",
    );

    const mintInfo = await callHandler({
      jsonrpc: "2.0",
      id: "mint-info",
      method: "getAccountInfo",
      params: [MINT, { encoding: "base64", commitment: "confirmed" }],
    });
    assert(
      mintInfo.status === 200 &&
        mintInfo.json?.id === "mint-info" &&
        (mintInfo.json.result as { params?: unknown[] } | undefined)?.params?.[1] !== undefined,
      "accepts dashboard mint getAccountInfo parameters",
    );

    const metadataInfo = await callHandler({
      jsonrpc: "2.0",
      id: "metadata-info",
      method: "getAccountInfo",
      params: [METADATA, { encoding: "base64", commitment: "confirmed" }],
    });
    assert(
      metadataInfo.status === 200 && metadataInfo.json?.id === "metadata-info",
      "accepts dashboard metadata getAccountInfo parameters",
    );

    const exactPrefix = '{"jsonrpc":"2.0","id":"exact","method":"getSlot","params":[],"pad":"';
    const exactSuffix = '"}';
    const exactBody = exactPrefix + "A".repeat(4096 - exactPrefix.length - exactSuffix.length) + exactSuffix;
    const exact = await callHandler(null, { raw: exactBody });
    assert(
      Buffer.byteLength(exactBody) === 4096 && exact.status === 200 && exact.json?.id === "exact",
      "accepts exact 4096-byte request body",
    );

    const overBody = exactPrefix + "A".repeat(4097 - exactPrefix.length - exactSuffix.length) + exactSuffix;
    const over = await callHandler(null, { raw: overBody });
    assert(over.status === 413, "rejects 4097-byte request body");
  });

  await withMockedFetch(async () => {
    return new Response("{}", {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Length": "262145" },
    });
  }, async () => {
    const declaredHuge = await callHandler({
      jsonrpc: "2.0",
      id: "declared-huge",
      method: "getSlot",
      params: [],
    });
    assert(
      declaredHuge.status === 502 && declaredHuge.json?.id === "declared-huge",
      "rejects declared upstream Content-Length above 262144",
    );
  });

  await withMockedFetch(async (_input, init) => {
    const payload = JSON.parse(String(init?.body)) as {
      id: unknown;
      method: string;
      params: unknown[];
    };
    return Response.json({
      jsonrpc: "2.0",
      id: payload.id,
      result: { method: payload.method, params: payload.params },
    });
  }, async () => {
    const mockedAllowed: Array<{ method: string; params: unknown[] }> = [
      { method: "getTokenSupply", params: [MINT] },
      { method: "getBalance", params: [WALLET] },
      { method: "getTokenAccountBalance", params: [ATA] },
      { method: "getAccountInfo", params: [METADATA, { encoding: "base64" }] },
      { method: "getSlot", params: [] },
      { method: "getSignaturesForAddress", params: [ATA, { limit: 15 }] },
      {
        method: "getTransaction",
        params: [SAMPLE_SIGNATURE, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }],
      },
    ];

    for (const item of mockedAllowed) {
      const response = await callHandler({
        jsonrpc: "2.0",
        id: `mock-${item.method}`,
        method: item.method,
        params: item.params,
      });
      const result = response.json?.result as { method?: string } | undefined;
      assert(
        response.status === 200 &&
          response.json?.id === `mock-${item.method}` &&
          result?.method === item.method,
        `forwards mocked ${item.method}`,
      );
    }

    const invalidCases: Array<{ id: string; method: string; params: unknown[] }> = [
      { id: "bad-supply", method: "getTokenSupply", params: ["not-a-key"] },
      { id: "bad-token-balance", method: "getTokenAccountBalance", params: ["2".repeat(32)] },
      { id: "bad-account", method: "getAccountInfo", params: [MINT, { encoding: "base64", dataSlice: { offset: 0, length: 1 } }] },
      { id: "bad-slot", method: "getSlot", params: [{ commitment: "recent" }] },
      { id: "bad-sigs-before", method: "getSignaturesForAddress", params: [ATA, { before: "2".repeat(64) }] },
      { id: "bad-tx-encoding", method: "getTransaction", params: [SAMPLE_SIGNATURE, { encoding: "binary" }] },
    ];

    for (const item of invalidCases) {
      const response = await callHandler({
        jsonrpc: "2.0",
        id: item.id,
        method: item.method,
        params: item.params,
      });
      assert(
        response.status === 400 &&
          response.json?.id === item.id &&
          response.json.error?.message === "Invalid method parameters",
        `rejects invalid ${item.method} parameters`,
      );
    }
  });

  await withMockedFetch(async (_input, init) => {
    const payload = JSON.parse(String(init?.body)) as { id: unknown };
    const prefix = `{"jsonrpc":"2.0","id":${JSON.stringify(payload.id)},"result":"`;
    const suffix = '"}';
    const body = prefix + "A".repeat(262144 - prefix.length - suffix.length) + suffix;
    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }, async () => {
    const exactUpstream = await callHandler({
      jsonrpc: "2.0",
      id: "exact-upstream",
      method: "getSlot",
      params: [],
    });
    assert(
      exactUpstream.status === 200 && exactUpstream.json?.id === "exact-upstream",
      "accepts exact 262144-byte upstream response",
    );
  });

  console.log(`RPC tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "RPC tests failed");
  process.exitCode = 1;
});
