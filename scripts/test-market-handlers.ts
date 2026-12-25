import { GET as getInventory } from "../api/estr-inventory.js";
import { GET as getPrice } from "../api/estr-price.js";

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

async function withMockedFetch<T>(
  mock: typeof fetch,
  run: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}

async function main(): Promise<void> {
  await withMockedFetch(async () => {
    return new Response("A".repeat(65537), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }, async () => {
    const inventory = await getInventory();
    const price = await getPrice();
    assert(inventory.status === 503, "inventory rejects oversized upstream body");
    assert(price.status === 502, "price rejects oversized upstream body");
  });

  await withMockedFetch(async () => {
    return new Response("not-json", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }, async () => {
    const inventory = await getInventory();
    const price = await getPrice();
    assert(inventory.status === 503, "inventory rejects malformed upstream JSON");
    assert(price.status === 502, "price rejects malformed upstream JSON");
  });

  await withMockedFetch(async () => {
    return Response.json({
      result: {
        value: {
          owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
          data: {
            parsed: {
              info: {
                mint: "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4",
                tokenAmount: { amount: "50000000000000", decimals: 9 },
              },
            },
          },
        },
      },
    });
  }, async () => {
    const inventory = await getInventory();
    const body = await inventory.json() as { availableEstr?: number; balanceRaw?: string };
    assert(
      inventory.status === 200 &&
        body.balanceRaw === "50000000000000" &&
        body.availableEstr === 50000,
      "inventory accepts a valid mocked token account",
    );
  });

  await withMockedFetch(async () => {
    return Response.json({
      pairs: [
        {
          baseToken: { address: "FxtNfwjqEspDV57cret5fuSxd2evv1cvSWJ1G3RDHSH4" },
          priceUsd: "1.25",
          priceNative: "0.01",
          liquidity: { usd: 100 },
          volume: { h24: 10 },
        },
      ],
    });
  }, async () => {
    const price = await getPrice();
    assert(price.status === 503, "price rejects liquidity below 250 USD");
  });

  await withMockedFetch(async () => {
    return Response.json({
      schemaVersion: "1.0.0",
      pairs: null,
      pair: null,
    });
  }, async () => {
    const price = await getPrice();
    const body = await price.json() as { error?: string };
    assert(
      price.status === 503 && body.error === "ESTR price feed unavailable",
      "price withholds a quote when the public feed lists no pair",
    );
  });

  console.log(`Market handler tests passed=${passed} failed=${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Market handler tests failed");
  process.exitCode = 1;
});
