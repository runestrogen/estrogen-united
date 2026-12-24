import http from "node:http";
import net from "node:net";
import { resolve } from "node:path";
import { createServer, preview, type PreviewServer, type ViteDevServer } from "vite";

const MAX_BODY_BYTES = 4096;
const CONFIG_FILE = resolve("vite.config.ts");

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

function paddedSlotBody(size: number): string {
  const prefix = '{"jsonrpc":"2.0","id":"exact","method":"getSlot","params":[],"pad":"';
  const suffix = '"}';
  const padLength = size - prefix.length - suffix.length;
  if (padLength < 0) {
    throw new Error(`Cannot pad JSON-RPC body to ${size} bytes`);
  }
  return prefix + "A".repeat(padLength) + suffix;
}

function listenPort(server: ViteDevServer | PreviewServer): number {
  const httpServer = server.httpServer;
  if (!httpServer) {
    throw new Error("Vite server did not create an HTTP server");
  }
  const address = httpServer.address();
  if (!address || typeof address === "string") {
    throw new Error("Vite server did not bind a TCP port");
  }
  return address.port;
}

async function postJson(
  port: number,
  body: string,
): Promise<{ status: number; text: string }> {
  const response = await fetch(`http://127.0.0.1:${port}/rpc`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  return { status: response.status, text: await response.text() };
}

async function postChunked(
  port: number,
  chunks: string[],
): Promise<{ status: number; text: string }> {
  return await new Promise((resolvePromise, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/rpc",
        method: "POST",
        headers: {
          "content-type": "application/json",
          "transfer-encoding": "chunked",
        },
      },
      (res) => {
        const parts: Buffer[] = [];
        res.on("data", (chunk: Buffer) => {
          parts.push(chunk);
        });
        res.on("end", () => {
          resolvePromise({
            status: res.statusCode ?? 0,
            text: Buffer.concat(parts).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    for (const chunk of chunks) req.write(chunk);
    req.end();
  });
}

async function readUntilClose(
  socket: net.Socket,
  timeoutMs: number,
): Promise<{ buffer: string; closed: boolean; elapsedMs: number }> {
  return await new Promise((resolvePromise, reject) => {
    let buffer = "";
    let settled = false;
    const started = Date.now();

    const finish = (closed: boolean) => {
      if (settled) return;
      settled = true;
      resolvePromise({
        buffer,
        closed,
        elapsedMs: Date.now() - started,
      });
    };

    socket.setTimeout(timeoutMs);
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
    });
    socket.on("timeout", () => {
      socket.destroy();
      finish(false);
    });
    socket.on("error", () => {
      finish(true);
    });
    socket.on("close", () => {
      finish(true);
    });
    socket.on("end", () => {
      socket.end();
    });
  });
}

async function postPartialBodyAndStall(
  port: number,
  declaredLength: number,
  timeoutMs: number,
): Promise<{ statusLine: string; body: string; closed: boolean; elapsedMs: number }> {
  const socket = net.connect(port, "127.0.0.1");
  await new Promise<void>((resolvePromise, reject) => {
    socket.on("connect", () => resolvePromise());
    socket.on("error", reject);
  });
  socket.write(
    "POST /rpc HTTP/1.1\r\n" +
      "Host: 127.0.0.1\r\n" +
      "Content-Type: application/json\r\n" +
      `Content-Length: ${declaredLength}\r\n` +
      "\r\n" +
      '{"jsonrpc"',
  );
  const result = await readUntilClose(socket, timeoutMs);
  return {
    statusLine: result.buffer.split("\r\n")[0] ?? "",
    body: result.buffer.split("\r\n\r\n")[1] ?? "",
    closed: result.closed,
    elapsedMs: result.elapsedMs,
  };
}

async function postDeclaredLengthWithoutBody(
  port: number,
  declaredLength: number,
): Promise<{ statusLine: string; body: string; closed: boolean; elapsedMs: number }> {
  const socket = net.connect(port, "127.0.0.1");
  await new Promise<void>((resolvePromise, reject) => {
    socket.on("connect", () => resolvePromise());
    socket.on("error", reject);
  });
  socket.write(
    "POST /rpc HTTP/1.1\r\n" +
      "Host: 127.0.0.1\r\n" +
      "Content-Type: application/json\r\n" +
      `Content-Length: ${declaredLength}\r\n` +
      "\r\n",
  );
  const result = await readUntilClose(socket, 1500);
  return {
    statusLine: result.buffer.split("\r\n")[0] ?? "",
    body: result.buffer.split("\r\n\r\n")[1] ?? "",
    closed: result.closed,
    elapsedMs: result.elapsedMs,
  };
}

async function postChunkedThenStall(
  port: number,
  bodyBytes: number,
): Promise<{ statusLine: string; body: string; closed: boolean; elapsedMs: number }> {
  const socket = net.connect(port, "127.0.0.1");
  await new Promise<void>((resolvePromise, reject) => {
    socket.on("connect", () => resolvePromise());
    socket.on("error", reject);
  });
  const payload = "A".repeat(bodyBytes);
  socket.write(
    "POST /rpc HTTP/1.1\r\n" +
      "Host: 127.0.0.1\r\n" +
      "Content-Type: application/json\r\n" +
      "Transfer-Encoding: chunked\r\n" +
      "\r\n" +
      `${payload.length.toString(16)}\r\n` +
      payload +
      "\r\n",
  );
  const result = await readUntilClose(socket, 1500);
  return {
    statusLine: result.buffer.split("\r\n")[0] ?? "",
    body: result.buffer.split("\r\n\r\n")[1] ?? "",
    closed: result.closed,
    elapsedMs: result.elapsedMs,
  };
}

async function postDeclaredLengthBeforeBody(
  port: number,
  declaredLength: number,
): Promise<{ statusLine: string; body: string; respondedBeforeBody: boolean }> {
  return await new Promise((resolvePromise, reject) => {
    const socket = net.connect(port, "127.0.0.1");
    let buffer = "";
    let respondedBeforeBody = false;
    const started = Date.now();

    socket.setTimeout(4000);
    socket.on("connect", () => {
      socket.write(
        "POST /rpc HTTP/1.1\r\n" +
          "Host: 127.0.0.1\r\n" +
          "Content-Type: application/json\r\n" +
          `Content-Length: ${declaredLength}\r\n` +
          "Connection: close\r\n" +
          "\r\n",
      );
      setTimeout(() => {
        if (!respondedBeforeBody) socket.end("A".repeat(declaredLength));
      }, 1500);
    });
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (!respondedBeforeBody && buffer.includes("\r\n\r\n")) {
        respondedBeforeBody = Date.now() - started < 1400;
        socket.end();
      }
    });
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error(`Timed out waiting for Content-Length rejection on port ${port}`));
    });
    socket.on("error", reject);
    socket.on("close", () => {
      resolvePromise({
        statusLine: buffer.split("\r\n")[0] ?? "",
        body: buffer.split("\r\n\r\n")[1] ?? "",
        respondedBeforeBody,
      });
    });
  });
}

async function runCases(label: string, port: number): Promise<void> {
  const declared = await postDeclaredLengthBeforeBody(port, 100000);
  assert(
    declared.respondedBeforeBody &&
      declared.statusLine.includes("413") &&
      declared.body.includes("Request body is too large"),
    `${label} rejects Content-Length above 4096 before reading the body`,
  );

  const chunked = await postChunked(port, [
    "A".repeat(3000),
    "A".repeat(3000),
  ]);
  assert(
    chunked.status === 413 && chunked.text.includes("Request body is too large"),
    `${label} rejects chunked body above 4096`,
  );

  const stalledLength = await postDeclaredLengthWithoutBody(port, 100000);
  assert(
    stalledLength.closed &&
      stalledLength.elapsedMs < 1500 &&
      stalledLength.statusLine.includes("413") &&
      stalledLength.body.includes("Request body is too large"),
    `${label} returns 413 and closes when Content-Length is large and the body never arrives`,
  );

  const stalledChunked = await postChunkedThenStall(port, MAX_BODY_BYTES + 1);
  assert(
    stalledChunked.closed &&
      stalledChunked.elapsedMs < 1500 &&
      stalledChunked.statusLine.includes("413") &&
      stalledChunked.body.includes("Request body is too large"),
    `${label} returns 413 and closes when a chunked client sends 4097 bytes then stalls`,
  );

  const exactBody = paddedSlotBody(MAX_BODY_BYTES);
  assert(Buffer.byteLength(exactBody) === MAX_BODY_BYTES, `${label} builds an exact 4096-byte body`);
  const exact = await postJson(port, exactBody);
  assert(
    exact.status === 200 && exact.text.includes('"result"'),
    `${label} accepts a request of exactly 4096 bytes`,
  );

  const small = await postJson(
    port,
    JSON.stringify({ jsonrpc: "2.0", id: "slot", method: "getSlot", params: [] }),
  );
  assert(
    small.status === 200 && small.text.includes('"result"'),
    `${label} accepts a normal small JSON-RPC request`,
  );

  const chunkedExact = await postChunked(port, [paddedSlotBody(MAX_BODY_BYTES)]);
  assert(
    chunkedExact.status === 200 && chunkedExact.text.includes('"result"'),
    `${label} accepts a chunked request of exactly 4096 bytes`,
  );

  const getRpc = await fetch(`http://127.0.0.1:${port}/rpc`);
  assert(
    getRpc.status === 405,
    `${label} rejects GET /rpc`,
  );

  const blocked = await postJson(
    port,
    JSON.stringify({ jsonrpc: "2.0", id: "health", method: "getHealth", params: [] }),
  );
  assert(
    blocked.status === 400 && blocked.text.includes("Method is not allowed"),
    `${label} rejects getHealth through the Vite RPC ingress`,
  );

  const apiFallback = await fetch(`http://127.0.0.1:${port}/api/site-content`);
  const apiFallbackText = await apiFallback.text();
  assert(
    apiFallback.status === 404 &&
      apiFallback.headers.get("content-type")?.includes("application/json") &&
      apiFallbackText.includes("API routes are not served by Vite"),
    `${label} returns JSON 404 for /api routes instead of homepage HTML`,
  );

  const stalledValid = await postPartialBodyAndStall(port, 80, 10000);
  assert(
    stalledValid.closed &&
      stalledValid.elapsedMs >= 7500 &&
      stalledValid.elapsedMs < 10000 &&
      stalledValid.statusLine.includes("408") &&
      stalledValid.body.includes("Request timed out"),
    `${label} times out and closes a stalled valid-size request`,
  );
}

async function main(): Promise<void> {
  const devServer = await createServer({
    configFile: CONFIG_FILE,
    server: { host: "127.0.0.1", port: 0, strictPort: false },
  });
  await devServer.listen();

  const previewServer = await preview({
    configFile: CONFIG_FILE,
    preview: { host: "127.0.0.1", port: 0, strictPort: false },
  });

  try {
    await runCases("Vite dev", listenPort(devServer));
    await runCases("Vite preview", listenPort(previewServer));
  } finally {
    await devServer.close();
    await previewServer.close();
  }

  console.log(`Vite RPC ingress tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Vite RPC ingress tests failed");
  process.exitCode = 1;
});
