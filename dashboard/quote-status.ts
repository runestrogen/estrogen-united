const FEED_UNAVAILABLE = "ESTR price feed unavailable";
const LIQUIDITY_TOO_LOW = "ESTR price unavailable or liquidity too low";

export function quoteUnavailableNote(apiError: string | undefined): string {
  if (apiError === FEED_UNAVAILABLE) {
    return "The public market feed is unavailable. No quote is shown.";
  }
  if (apiError === LIQUIDITY_TOO_LOW) {
    return "The public market feed reports liquidity below the safety floor. No quote is shown.";
  }
  return "Market reference is temporarily unavailable.";
}

export async function readPriceError(response: Response): Promise<string | undefined> {
  try {
    const body = await response.json() as { error?: unknown };
    return typeof body.error === "string" ? body.error : undefined;
  } catch {
    return undefined;
  }
}
