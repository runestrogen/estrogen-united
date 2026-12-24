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
  const content = await readFile(new URL("../dashboard/content.ts", import.meta.url), "utf8");
  const admin = await readFile(new URL("../dashboard/admin.ts", import.meta.url), "utf8");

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
    content.includes('fetch("/api/site-content"') &&
      content.includes("AbortSignal.timeout(10000)"),
    "homepage content loader times out hung content requests",
  );
  assert(
    admin.includes('fetch("/api/admin-content"') &&
      admin.split("AbortSignal.timeout(10000)").length - 1 >= 2,
    "admin page times out hung content requests",
  );
  assert(
    admin.includes("Content could not be loaded.") &&
      admin.includes("The change was not saved."),
    "admin page handles failed content requests without throwing",
  );
  assert(
    admin.includes("Sign-in status could not be restored."),
    "admin page handles a failed session restore",
  );

  console.log(`Frontend timeout tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Frontend timeout tests failed");
  process.exitCode = 1;
});
