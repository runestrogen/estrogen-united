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

async function main(): Promise<void> {
  const buy = await readFile(new URL("../dashboard/buy.ts", import.meta.url), "utf8");
  const terminal = await readFile(new URL("../dashboard/main.ts", import.meta.url), "utf8");

  assert(
    buy.includes('fetch("/api/estr-price"') && buy.includes("AbortSignal.timeout(10000)"),
    "buy page times out hung price requests",
  );
  assert(
    buy.includes('fetch("/api/estr-inventory"') &&
      buy.split("AbortSignal.timeout(10000)").length - 1 >= 2,
    "buy page times out hung inventory requests",
  );
  assert(
    terminal.includes("AbortSignal.timeout(15000)"),
    "terminal times out hung RPC requests",
  );
  assert(
    terminal.includes("Live token data is temporarily unavailable.") &&
      terminal.includes("Could not load transactions.") &&
      !terminal.includes('error instanceof Error ? error.message'),
    "terminal does not surface raw RPC error messages",
  );
  assert(
    terminal.includes('fetch("/api/estr-price"') &&
      terminal.includes("AbortSignal.timeout(10000)"),
    "terminal times out hung market requests",
  );
  assert(
    terminal.includes("Market reference is temporarily unavailable."),
    "terminal shows a generic message when market data fails",
  );

  console.log(`Frontend timeout tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Frontend timeout tests failed");
  process.exitCode = 1;
});
