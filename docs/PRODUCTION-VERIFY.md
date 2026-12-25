# ESTR production verification

Use these checks after a public website release. Do not print secrets.

## Pages

- `https://estrogen-united.vercel.app/`
- `/about.html`
- `/litepaper.html`
- `/organizations.html`
- `/terminal.html`
- `/buy.html`
- `/faq.html`
- `/mining.html`
- `/relaunch.html`
- an unknown path such as `/this-page-does-not-exist` should return the branded not-found page
- `/robots.txt`
- `/sitemap.xml`
- `/og.png`
- `/favicon.svg`

`/admin.html` and the CMS, organization, and reviewer APIs should stay unpublished until production Supabase configuration and migrations are approved.

## RPC

POST JSON to `/rpc` and `/api/rpc`.

Allowed read methods used by the terminal include `getSlot`, `getTokenSupply`, and `getAccountInfo`.

These must be rejected:

- `getHealth`
- `sendTransaction`
- `simulateTransaction`
- `requestAirdrop`
- batch arrays
- GET
- non-JSON content types
- bodies larger than 4096 bytes

## Quote APIs

- `/api/estr-inventory` should return the stock-wallet balance or a generic 503.
- `/api/estr-price` should return a quote only when the public pair reports enough liquidity. A 503 is expected when the feed lists no pair or liquidity is too low.
- Terminal, about, and litepaper should show the on-chain token name Estrogen United.
- The terminal should not invent a holder count.
