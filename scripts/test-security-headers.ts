import { readFile } from "node:fs/promises";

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

const vercel = JSON.parse(
  await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
) as {
  rewrites?: Array<{ source: string; destination: string }>;
  headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};

const globalHeaders = vercel.headers?.find((entry) => entry.source === "/(.*)")?.headers ?? [];
const headerMap = new Map(globalHeaders.map((header) => [header.key, header.value]));
const csp = headerMap.get("Content-Security-Policy") ?? "";

assert(
  vercel.rewrites?.some((rule) => rule.source === "/rpc" && rule.destination === "/api/rpc"),
  "production rewrites /rpc to /api/rpc",
);
assert(headerMap.get("X-Content-Type-Options") === "nosniff", "sets nosniff");
assert(headerMap.get("X-Frame-Options") === "DENY", "sets frame denial");
assert(
  (headerMap.get("Strict-Transport-Security") ?? "").includes("max-age=63072000"),
  "sets HSTS",
);
assert(csp.includes("default-src 'self'"), "CSP defaults to self");
assert(csp.includes("frame-ancestors 'none'"), "CSP blocks framing");
assert(csp.includes("connect-src 'self'"), "public CSP keeps connect-src on self");
assert(!csp.includes("SUPABASE_SECRET"), "CSP does not mention server secrets");

assert(
  !(vercel.headers ?? []).some((entry) => entry.source === "/admin.html"),
  "public release does not publish admin headers or an admin route",
);

console.log(`Security header tests passed=${passed} failed=${failed}`);
if (failed > 0) process.exitCode = 1;
