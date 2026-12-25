/// <reference types="vite/client" />

import "./style.css";
import { quoteUnavailableNote, readPriceError } from "./quote-status.js";

const MINT = "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4";
const WALLET = "4hxgifgE65QDNTNLHB8PBXPYbnyDsyNkBDwdL4EJM1Mm";
const ATA = "Cpiu3ZE2Wd4xQW5BGEBubdomCbvc9i58LdBSuHQ7aH81";
const METADATA = "4znMhBo4sKWjndc3oxuzQNeWupmtfdgCmVHicL4XQLQE";

const elements = {
  supply: document.querySelector("#supply")!,
  solBalance: document.querySelector("#sol-balance")!,
  estrBalance: document.querySelector("#estr-balance")!,
  metadataStatus: document.querySelector("#metadata-status")!,
  tokenName: document.querySelector("#token-name")!,
  tokenSymbol: document.querySelector("#token-symbol")!,
  marketQuote: document.querySelector("#market-quote")!,
  marketNote: document.querySelector("#market-note")!,
  mintAuthorityStatus: document.querySelector<HTMLElement>("#mint-authority-status")!,
  mintAuthorityConfig: document.querySelector<HTMLElement>("#mint-authority-config")!,
  freezeAuthorityStatus: document.querySelector<HTMLElement>("#freeze-authority-status")!,
  freezeAuthorityConfig: document.querySelector<HTMLElement>("#freeze-authority-config")!,
  metadataAuthorityStatus: document.querySelector<HTMLElement>("#metadata-authority-status")!,
  metadataMutableStatus: document.querySelector<HTMLElement>("#metadata-mutable-status")!,
  rpcSlot: document.querySelector("#rpc-slot")!,
  connectionStatus: document.querySelector("#connection-status")!,
  statusDot: document.querySelector("#status-dot")!,
  lastUpdated: document.querySelector("#last-updated")!,
};

interface RpcResponse<T> {
  result?: T;
  error?: { message: string };
}

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch("/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: method,
      method,
      params,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`RPC HTTP error: ${response.status}`);
  }

  const data = (await response.json()) as RpcResponse<T>;

  if (data.error) throw new Error(data.error.message);
  if (data.result === undefined) throw new Error(`No result returned by ${method}`);

  return data.result;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function displayNumber(value: string | number, maximumDecimals = 4): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return "Unavailable";

  return number.toLocaleString("en-US", {
    maximumFractionDigits: maximumDecimals,
  });
}

function setConnection(online: boolean): void {
  elements.connectionStatus.textContent = online ? "CONNECTED" : "DISCONNECTED";
  elements.statusDot.className = online ? "status-dot online" : "status-dot offline";
}

let dashboardRefreshInFlight = false;
let securityRefreshInFlight = false;
let historyRefreshInFlight = false;

async function refreshDashboard(): Promise<void> {
  if (dashboardRefreshInFlight) return;
  dashboardRefreshInFlight = true;
  try {
    const [supply, balance, tokenBalance, metadataAccount, slot] =
      await Promise.all([
        rpc<{ value: { uiAmountString: string; decimals: number } }>(
          "getTokenSupply", [MINT]
        ),
        rpc<{ value: number }>("getBalance", [WALLET]),
        rpc<{ value: { uiAmountString: string } }>(
          "getTokenAccountBalance", [ATA]
        ),
        rpc<{ value: { owner: string } | null }>(
          "getAccountInfo", [METADATA, { encoding: "base64" }]
        ),
        rpc<number>("getSlot"),
      ]);

    elements.supply.textContent =
      `${supply.value.uiAmountString} ESTR`;

    elements.solBalance.textContent =
      `${displayNumber(balance.value / 1_000_000_000, 6)} SOL`;

    elements.estrBalance.textContent =
      `${displayNumber(tokenBalance.value.uiAmountString, 4)} ESTR`;

    elements.metadataStatus.textContent =
      metadataAccount.value ? "Account found" : "Not found";

    elements.metadataStatus.className =
      metadataAccount.value ? "good" : "";

    elements.rpcSlot.textContent = slot.toLocaleString("en-US");

    setConnection(true);
    elements.lastUpdated.textContent = `Updated ${new Date().toLocaleTimeString()}`;
  } catch (error) {
    console.error("ESTR dashboard refresh failed:", error);
    setConnection(false);
    elements.lastUpdated.textContent = "Live token data is temporarily unavailable.";
  } finally {
    dashboardRefreshInFlight = false;
  }
}



const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const METADATA_PROGRAM = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

interface OnChainAccount {
  owner: string;
  data: [string, string];
}

function encodeBase58(bytes: Uint8Array): string {
  let number = 0n;
  for (const byte of bytes) number = number * 256n + BigInt(byte);

  let result = "";
  while (number > 0n) {
    result = BASE58[Number(number % 58n)] + result;
    number /= 58n;
  }

  for (const byte of bytes) {
    if (byte !== 0) break;
    result = "1" + result;
  }
  return result;
}

function decodeAccount(account: OnChainAccount): Uint8Array {
  if (account.data[1] !== "base64") throw new Error("Unexpected account encoding");
  return Uint8Array.from(atob(account.data[0]), c => c.charCodeAt(0));
}

function readMetadata(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 0;

  const requireBytes = (n: number) => {
    if (offset + n > data.length) throw new Error("Metadata data is truncated");
  };

  const readString = () => {
    requireBytes(4);
    const length = view.getUint32(offset, true);
    offset += 4;
    requireBytes(length);
    const value = new TextDecoder().decode(data.slice(offset, offset + length));
    offset += length;
    return value;
  };

  if (data[0] !== 4) throw new Error("Unexpected metadata account type");

  const authority = encodeBase58(data.slice(1, 33));
  const mint = encodeBase58(data.slice(33, 65));
  offset = 65;

  const name = readString().replace(/\0/g, "").trim();
  const symbol = readString().replace(/\0/g, "").trim();
  readString();

  requireBytes(3);
  offset += 2;

  const creatorsOption = data[offset++];
  if (creatorsOption === 1) {
    requireBytes(4);
    const count = view.getUint32(offset, true);
    offset += 4;
    requireBytes(count * 34);
    offset += count * 34;
  } else if (creatorsOption !== 0) {
    throw new Error("Invalid creators option");
  }

  requireBytes(2);
  offset += 1;
  if (data[offset] !== 0 && data[offset] !== 1) {
    throw new Error("Invalid metadata mutability flag");
  }

  return { authority, mint, mutable: data[offset] === 1, name, symbol };
}

function setSecurityStatus(element: HTMLElement, value: string, positive: boolean) {
  element.textContent = value;
  element.className = positive ? "good" : "";
}

function setSecurityUnverified() {
  for (const element of [
    elements.mintAuthorityStatus,
    elements.mintAuthorityConfig,
    elements.freezeAuthorityStatus,
    elements.freezeAuthorityConfig,
    elements.metadataAuthorityStatus,
    elements.metadataMutableStatus,
  ]) {
    element.textContent = "UNVERIFIED";
    element.className = "";
  }
}

async function refreshSecurity(): Promise<void> {
  if (securityRefreshInFlight) return;
  securityRefreshInFlight = true;
  try {
    const [mintResult, metadataResult] = await Promise.all([
      rpc<{ value: OnChainAccount | null }>(
        "getAccountInfo", [MINT, { encoding: "base64", commitment: "confirmed" }]
      ),
      rpc<{ value: OnChainAccount | null }>(
        "getAccountInfo", [METADATA, { encoding: "base64", commitment: "confirmed" }]
      ),
    ]);

    if (!mintResult.value || !metadataResult.value) {
      throw new Error("Mint or metadata account not found");
    }
    if (mintResult.value.owner !== TOKEN_PROGRAM) {
      throw new Error("Unexpected mint program owner");
    }
    if (metadataResult.value.owner !== METADATA_PROGRAM) {
      throw new Error("Unexpected metadata program owner");
    }

    const mintData = decodeAccount(mintResult.value);
    if (mintData.length !== 82) throw new Error("Unexpected mint account size");

    const view = new DataView(mintData.buffer, mintData.byteOffset, mintData.byteLength);
    const mintOption = view.getUint32(0, true);
    const freezeOption = view.getUint32(46, true);

    if (mintOption > 1 || freezeOption > 1) {
      throw new Error("Invalid mint authority data");
    }

    const mintAuthority = mintOption === 1 ? encodeBase58(mintData.slice(4, 36)) : null;
    const freezeAuthority = freezeOption === 1 ? encodeBase58(mintData.slice(50, 82)) : null;

    const metadata = readMetadata(decodeAccount(metadataResult.value));
    if (metadata.mint !== MINT) throw new Error("Metadata mint address mismatch");
    elements.tokenName.textContent = metadata.name || "Unavailable";
    elements.tokenSymbol.textContent = metadata.symbol || "Unavailable";

    const mintLabel = mintAuthority === WALLET ? "Active · ESTR wallet" :
      mintAuthority ? "Active · Other wallet" : "Disabled";
    const freezeLabel = freezeAuthority ? "Active · Authority exists" : "Disabled";

    const mintAuthoritySafe = mintAuthority === null || mintAuthority === WALLET;
    setSecurityStatus(elements.mintAuthorityStatus, mintLabel, mintAuthoritySafe);
    setSecurityStatus(elements.mintAuthorityConfig, mintLabel, mintAuthoritySafe);

    setSecurityStatus(elements.freezeAuthorityStatus, freezeLabel, freezeAuthority === null);
    setSecurityStatus(elements.freezeAuthorityConfig, freezeLabel, freezeAuthority === null);

    setSecurityStatus(
      elements.metadataAuthorityStatus,
      metadata.authority === WALLET ? "ESTR wallet verified" : "Different authority",
      metadata.authority === WALLET,
    );

    setSecurityStatus(
      elements.metadataMutableStatus,
      metadata.mutable ? "Enabled" : "Locked",
      !metadata.mutable,
    );
  } catch (error) {
    console.error("ESTR security verification failed:", error);
    setSecurityUnverified();
    elements.tokenName.textContent = "UNVERIFIED";
    elements.tokenSymbol.textContent = "UNVERIFIED";
  } finally {
    securityRefreshInFlight = false;
  }
}

let marketRefreshInFlight = false;

async function refreshMarket(): Promise<void> {
  if (marketRefreshInFlight) return;
  marketRefreshInFlight = true;
  try {
    const response = await fetch("/api/estr-price", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const apiError = await readPriceError(response);
      elements.marketQuote.textContent = "Unavailable";
      elements.marketNote.textContent = quoteUnavailableNote(apiError);
      return;
    }
    const data = await response.json() as {
      priceUsd?: number;
      priceNative?: number;
      liquidityUsd?: number;
    };
    if (
      !Number.isFinite(data.priceUsd) || (data.priceUsd ?? 0) <= 0 ||
      !Number.isFinite(data.priceNative) || (data.priceNative ?? 0) <= 0 ||
      !Number.isFinite(data.liquidityUsd)
    ) {
      throw new Error("Invalid price data");
    }
    elements.marketQuote.textContent =
      `$${data.priceUsd!.toFixed(8)} · ${data.priceNative!.toFixed(9)} SOL`;
    elements.marketNote.textContent =
      `Indicative public quote · Liquidity $${data.liquidityUsd!.toFixed(2)}. Not a guaranteed execution price.`;
  } catch {
    elements.marketQuote.textContent = "Unavailable";
    elements.marketNote.textContent =
      "Market reference is temporarily unavailable.";
  } finally {
    marketRefreshInFlight = false;
  }
}

interface HistorySignature {
  signature: string;
  blockTime: number | null;
  confirmationStatus?: string;
}

async function refreshTransactionHistory(): Promise<void> {
  const container = document.querySelector<HTMLElement>("#transaction-history");
  const count = document.querySelector<HTMLElement>("#history-count");
  if (!container || !count) return;
  if (historyRefreshInFlight) return;
  historyRefreshInFlight = true;

  try {
    const signatures = await rpc<HistorySignature[]>(
      "getSignaturesForAddress", [ATA, { limit: 15 }]
    );

    if (signatures.length === 0) {
      count.textContent = "0 TRANSACTIONS";
      container.textContent = "No recent transactions were found for this token account.";
      return;
    }

    const results = await Promise.all(
      signatures.map(async item => {
        const tx = await rpc<any>("getTransaction", [
          item.signature,
          { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }
        ]);
        return { item, tx };
      })
    );

    container.innerHTML = results.map(({ item, tx }) => {
      let amount = 0;
      let decimals = 9;

      if (tx?.meta && tx?.transaction?.message) {
        const keys = tx.transaction.message.accountKeys ?? [];
        const ataIndex = keys.findIndex((key: any) =>
          (typeof key === "string" ? key : key.pubkey) === ATA
        );

        const pre = tx.meta.preTokenBalances ?? [];
        const post = tx.meta.postTokenBalances ?? [];
        const before = pre.find((b: any) =>
          b.accountIndex === ataIndex && b.mint === MINT
        );
        const after = post.find((b: any) =>
          b.accountIndex === ataIndex && b.mint === MINT
        );

        const beforeAmount = BigInt(before?.uiTokenAmount?.amount ?? "0");
        const afterAmount = BigInt(after?.uiTokenAmount?.amount ?? "0");
        decimals = after?.uiTokenAmount?.decimals ??
          before?.uiTokenAmount?.decimals ?? 9;
        amount = Number(afterAmount - beforeAmount) / (10 ** decimals);
      }

      const instructions = [
        ...(tx?.transaction?.message?.instructions ?? []),
        ...(tx?.meta?.innerInstructions ?? []).flatMap((group: any) => group.instructions ?? [])
      ];

      const tokenInstructions = instructions
        .filter((instruction: any) => instruction.program === "spl-token")
        .map((instruction: any) => ({
          type: instruction.parsed?.type,
          info: instruction.parsed?.info ?? {}
        }));

      let type = amount > 0 ? "RECEIVE" : amount < 0 ? "SEND" : "ACTIVITY";

      if (tokenInstructions.some((i: any) =>
        ["mintTo", "mintToChecked"].includes(i.type) && i.info.account === ATA
      )) {
        type = "MINT";
      } else if (tokenInstructions.some((i: any) =>
        ["burn", "burnChecked"].includes(i.type) && i.info.account === ATA
      )) {
        type = "BURN";
      } else if (tokenInstructions.some((i: any) =>
        ["transfer", "transferChecked"].includes(i.type) && i.info.destination === ATA
      )) {
        type = "RECEIVE";
      } else if (tokenInstructions.some((i: any) =>
        ["transfer", "transferChecked"].includes(i.type) && i.info.source === ATA
      )) {
        type = "SEND";
      }
      const date = item.blockTime
        ? new Date(item.blockTime * 1000).toLocaleString()
        : "Date unavailable";
      const slot = tx?.slot ? Number(tx.slot).toLocaleString("en-US") : "Unavailable";
      const fee = tx?.meta?.fee != null
        ? `${displayNumber(tx.meta.fee / 1_000_000_000, 6)} SOL`
        : "Unavailable";
      const confirmation = item.confirmationStatus ?? "unknown";
      const amountText = amount === 0
        ? "—"
        : `${amount > 0 ? "+" : ""}${displayNumber(amount, 4)} ESTR`;
      const shortSignature =
        item.signature.slice(0, 8) + "..." + item.signature.slice(-8);
      const safeSignature = escapeHtml(item.signature);
      const safeShortSignature = escapeHtml(shortSignature);
      const safeConfirmation = escapeHtml(confirmation.toUpperCase());
      const safeDate = escapeHtml(date);
      const safeSlot = escapeHtml(slot);
      const safeFee = escapeHtml(fee);
      const safeAmount = escapeHtml(amountText);
      const safeType = escapeHtml(type);

      return `
        <div class="transaction-row">
          <div class="transaction-main">
            <span class="transaction-type transaction-${safeType.toLowerCase()}">${safeType}</span>
            <span class="transaction-meta">${safeDate}</span>
          </div>
          <div class="transaction-amount">${safeAmount}</div>
          <div class="transaction-details">
            <span>Slot ${safeSlot}</span>
            <span>Fee ${safeFee}</span>
            <span>${safeConfirmation}</span>
          </div>
          <a href="https://explorer.solana.com/tx/${safeSignature}"
             target="_blank" rel="noopener noreferrer">${safeShortSignature} ↗</a>
        </div>`;
    }).join("");

    count.textContent = `${results.length} TRANSACTION${results.length === 1 ? "" : "S"}`;
  } catch (error) {
    console.error("ESTR transaction history failed:", error);
    count.textContent = "ERROR";
    container.textContent = "Transaction history is temporarily unavailable. You can still inspect the token account on Solana Explorer.";
  } finally {
    historyRefreshInFlight = false;
  }
}

void refreshTransactionHistory();
window.setInterval(() => {
  void refreshTransactionHistory();
}, 60_000);

void refreshDashboard();
void refreshSecurity();
void refreshMarket();
window.setInterval(() => {
  void refreshMarket();
}, 60_000);

window.setInterval(() => {
  void refreshDashboard();
  void refreshSecurity();
}, 30_000);


// Copy on-chain addresses
document.querySelectorAll<HTMLButtonElement>(".copy-button").forEach(button => {
  button.addEventListener("click", async () => {
    const address = button.dataset.copy;
    if (!address) return;

    try {
      await navigator.clipboard.writeText(address);
      button.textContent = "COPIED";
      setTimeout(() => button.textContent = "COPY", 1500);
    } catch (error) {
      console.error("Address copy failed:", error);
      button.textContent = "FAILED";
      setTimeout(() => button.textContent = "COPY", 1500);
    }
  });
});
