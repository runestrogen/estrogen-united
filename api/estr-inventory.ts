import { readLimitedResponse } from "../server/http/read-limited-body.js";

const MINT = "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4";
const TOKEN_ACCOUNT = "7QaBFpB9m2i9RwG2g6W56mude3ihARR5UtXwuC4SmkhH";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const MAX_UPSTREAM_BYTES = 65536;

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [TOKEN_ACCOUNT, { encoding: "jsonParsed", commitment: "confirmed" }]
      }),
      signal: AbortSignal.timeout(8000)
    });

    if (!upstream.ok) throw new Error("Solana RPC unavailable");

    const upstreamText = await readLimitedResponse(upstream, MAX_UPSTREAM_BYTES);
    if (upstreamText === null) throw new Error("Solana RPC response too large");

    const data = JSON.parse(upstreamText) as {
      result?: {
        value?: {
          owner?: string;
          data?: {
            parsed?: {
              info?: {
                mint?: string;
                tokenAmount?: { amount?: string; decimals?: number };
              };
            };
          };
        } | null;
      };
    };

    const account = data.result?.value;
    const info = account?.data?.parsed?.info;
    const amount = info?.tokenAmount?.amount;
    const decimals = info?.tokenAmount?.decimals;

    if (
      !account ||
      account.owner !== TOKEN_PROGRAM ||
      info?.mint !== MINT ||
      typeof amount !== "string" ||
      decimals !== 9
    ) throw new Error("Invalid ESTR inventory account");

    return Response.json({
      mint: MINT,
      tokenAccount: TOKEN_ACCOUNT,
      balanceRaw: amount,
      decimals,
      availableEstr: Number(amount) / 1e9,
      source: "Solana mainnet"
    }, {
      headers: { "Cache-Control": "public, max-age=10, stale-while-revalidate=10" }
    });
  } catch {
    return Response.json(
      { error: "ESTR inventory unavailable" },
      { status: 503 }
    );
  }
}
