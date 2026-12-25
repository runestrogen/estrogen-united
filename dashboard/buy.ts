import "./style.css";
import { quoteUnavailableNote, readPriceError } from "./quote-status.js";

const quantity = document.querySelector<HTMLInputElement>("#quantity")!;
const connectButton = document.querySelector<HTMLButtonElement>("#connect-wallet")!;
const walletStatus = document.querySelector<HTMLElement>("#wallet-status")!;
const orderStatus = document.querySelector<HTMLElement>("#order-status")!;
const solQuote = document.querySelector<HTMLElement>("#sol-quote")!;
const quoteNote = solQuote.parentElement?.querySelector<HTMLElement>(".metric-note");
const inventoryStatus = document.querySelector<HTMLElement>("#inventory-status")!;

interface SolanaProvider {
  isPhantom?: boolean;
  connect(): Promise<{ publicKey: { toString(): string } }>;
}

interface PriceResponse {
  priceUsd: number;
  priceNative: number;
  liquidityUsd: number;
}

interface InventoryResponse {
  availableEstr: number;
}

let marketPrice: PriceResponse | null = null;
let availableInventory: number | null = null;

function getProvider(): SolanaProvider | undefined {
  const providers = window as Window & { solana?: SolanaProvider };
  return providers.solana?.isPhantom ? providers.solana : undefined;
}

function updateQuote(): void {
  const amount = Number(quantity.value);

  if (availableInventory === null) {
    solQuote.textContent = "Waiting for inventory...";
    orderStatus.textContent = "Checking the public ESTR inventory record.";
    return;
  }

  if (!Number.isInteger(amount) || amount < 1 || amount > availableInventory) {
    solQuote.textContent = "Unavailable";
    orderStatus.textContent = `Enter a quantity between 1 and ${availableInventory.toLocaleString()} ESTR.`;
    return;
  }

  if (!marketPrice) {
    solQuote.textContent = "Price unavailable";
    orderStatus.textContent = "Market reference is currently unavailable.";
    return;
  }

  const usd = amount * marketPrice.priceUsd;
  const sol = amount * marketPrice.priceNative;

  solQuote.textContent = `$${usd.toFixed(4)} USD · ${sol.toFixed(6)} SOL`;
  orderStatus.textContent = `${amount.toLocaleString()} ESTR selected. Indicative market estimate only.`;
}

async function loadMarketPrice(): Promise<void> {
  solQuote.textContent = "Loading market reference...";
  try {
    const response = await fetch("/api/estr-price", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const apiError = await readPriceError(response);
      marketPrice = null;
      solQuote.textContent = "Price unavailable";
      if (quoteNote) quoteNote.textContent = `${quoteUnavailableNote(apiError)} No payment will be requested.`;
      orderStatus.textContent = "Price feed unavailable. Please try again later.";
      return;
    }

    const data = await response.json() as PriceResponse;
    if (
      !Number.isFinite(data.priceUsd) || data.priceUsd <= 0 ||
      !Number.isFinite(data.priceNative) || data.priceNative <= 0
    ) throw new Error("Invalid price data");

    marketPrice = data;
    if (quoteNote) {
      quoteNote.textContent = `Indicative market estimate · Liquidity: $${data.liquidityUsd.toFixed(2)}. Not a guaranteed execution price.`;
    }
    updateQuote();
  } catch {
    marketPrice = null;
    solQuote.textContent = "Price unavailable";
    if (quoteNote) quoteNote.textContent = `${quoteUnavailableNote(undefined)} No payment will be requested.`;
    orderStatus.textContent = "Price feed unavailable. Please try again later.";
  }
}

async function loadInventory(): Promise<void> {
  try {
    const response = await fetch("/api/estr-inventory", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Inventory unavailable");

    const data = await response.json() as InventoryResponse;
    if (!Number.isFinite(data.availableEstr) || data.availableEstr < 0) {
      throw new Error("Invalid inventory data");
    }

    availableInventory = data.availableEstr;
    quantity.max = String(availableInventory);
    quantity.disabled = availableInventory < 1;

    if (availableInventory < 1) {
      quantity.value = "0";
      inventoryStatus.textContent = "No ESTR is recorded in the public inventory account.";
    } else {
      if (Number(quantity.value) > availableInventory || Number(quantity.value) < 1) {
        quantity.value = String(Math.min(1000, availableInventory));
      }
      inventoryStatus.textContent = `${availableInventory.toLocaleString()} ESTR recorded in the public inventory account.`;
    }
    updateQuote();
  } catch {
    availableInventory = null;
    quantity.disabled = true;
    inventoryStatus.textContent = "Inventory unavailable. Quantity selection is disabled.";
    updateQuote();
  }
}

connectButton.addEventListener("click", async () => {
  const provider = getProvider();
  if (!provider) {
    walletStatus.textContent = "Phantom wallet not detected. Install Phantom to continue.";
    return;
  }

  connectButton.disabled = true;
  walletStatus.textContent = "Waiting for wallet approval...";
  try {
    const account = await provider.connect();
    walletStatus.textContent = `Connected: ${account.publicKey.toString()}`;
    orderStatus.textContent = "Wallet connected. Checkout is not yet enabled.";
  } catch {
    walletStatus.textContent = "Wallet connection cancelled or unavailable.";
  } finally {
    connectButton.disabled = false;
  }
});

quantity.addEventListener("input", updateQuote);

void loadMarketPrice();
void loadInventory();
