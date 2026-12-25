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
  const source = await readFile(new URL("../dashboard/main.ts", import.meta.url), "utf8");
  const html = await readFile(new URL("../dashboard/terminal.html", import.meta.url), "utf8");

  assert(
    source.includes('metadata.mutable ? "Enabled" : "Locked"') &&
      source.includes("!metadata.mutable"),
    "marks locked metadata as the safe terminal state",
  );
  assert(
    source.includes("mintAuthority === null || mintAuthority === WALLET"),
    "treats disabled or project-wallet mint authority as safe",
  );
  assert(
    source.includes("freezeAuthority === null"),
    "treats disabled freeze authority as safe",
  );
  assert(
    source.includes("escapeHtml(item.signature)"),
    "escapes transaction signatures before HTML insertion",
  );
  assert(
    source.includes("if (dashboardRefreshInFlight) return;") &&
      source.includes("if (securityRefreshInFlight) return;") &&
      source.includes("if (historyRefreshInFlight) return;"),
    "skips overlapping dashboard, security, and history refreshes",
  );
  assert(
    source.includes("AbortSignal.timeout(15000)"),
    "times out hung dashboard RPC requests",
  );
  assert(
    html.includes('id="metadata-mutable-status"') &&
      html.includes('id="mint-authority-status"') &&
      html.includes('id="freeze-authority-status"') &&
      html.includes('id="freeze-authority-config"'),
    "terminal page includes the security status fields",
  );
  assert(
    source.includes('rel="noopener noreferrer">${safeShortSignature}'),
    "transaction explorer links use noopener noreferrer",
  );
  assert(
    html.includes("Live token record.") && !html.includes("Good evening."),
    "terminal heading does not depend on the time of day",
  );
  assert(
    source.includes("Live token data is temporarily unavailable.") &&
      source.includes('container.textContent = "Transaction history is temporarily unavailable. You can still inspect the token account on Solana Explorer."') &&
      source.includes('container.textContent = "No recent transactions were found for this token account."'),
    "terminal shows generic messages when live data fails",
  );
  assert(
    source.includes("metadata.name") && source.includes('elements.tokenName.textContent'),
    "terminal reads the live metadata name",
  );
  assert(
    html.includes("does not publish a holder count") &&
      !html.includes('id="holder-list"'),
    "terminal does not invent or scrape a holder list",
  );

  console.log(`Terminal security tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Terminal security tests failed");
  process.exitCode = 1;
});
