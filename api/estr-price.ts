import { readLimitedResponse } from "../server/http/read-limited-body.js";

const MINT = "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4";
const PAIR = "FCN3wobBMFD9Cos1VD6CrxHqVY2bdZ3VLVWZ4szqMYmq";
const MAX_UPSTREAM_BYTES = 65536;

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch(
      `https://api.dexscreener.com/latest/dex/pairs/solana/${PAIR}`, 
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) }
    );
    if (!upstream.ok) throw new Error("DEX Screener unavailable");
    const upstreamText = await readLimitedResponse(upstream, MAX_UPSTREAM_BYTES);
    if (upstreamText === null) throw new Error("DEX Screener response too large");
    const data = JSON.parse(upstreamText) as {
      pairs?: Array<{ baseToken?: { address?: string }; priceUsd?: string; priceNative?: string; liquidity?: { usd?: number }; volume?: { h24?: number } }> | null
    };
    const pairs = Array.isArray(data.pairs) ? data.pairs : [];
    const pair = pairs.find(p => p.baseToken?.address === MINT);
    if (!pair) {
      return Response.json({ error: "ESTR price feed unavailable" }, { status: 503 });
    }
    const price = Number(pair.priceUsd);
    const nativePrice = Number(pair.priceNative);
    const liquidity = Number(pair.liquidity?.usd);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(nativePrice) || nativePrice <= 0 || !Number.isFinite(liquidity) || liquidity < 250) {
      return Response.json({ error: "ESTR price unavailable or liquidity too low" }, { status: 503 });
    }
    return Response.json({
      mint: MINT, priceUsd: price, priceNative: nativePrice, liquidityUsd: liquidity,
      volume24hUsd: pair.volume?.h24 ?? 0, source: "DEX Screener"
    }, { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=15" } });
  } catch {
    return Response.json({ error: "ESTR price feed unavailable" }, { status: 502 });
  }
}
