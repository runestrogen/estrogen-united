# Estrogen United public site

This note covers the public website only. It does not authorize token, wallet, or database changes.

## Public pages

- `/` homepage
- `/about.html`
- `/litepaper.html`
- `/organizations.html`
- `/terminal.html`
- `/buy.html` quote page; checkout is not enabled

## Environment names

Public browser names:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Server-only names:

- `SUPABASE_SECRET_KEY`
- `RATE_LIMIT_SECRET`

Do not put server secrets in `VITE_` variables, frontend bundles, or git.

## RPC

The public terminal posts read-only JSON-RPC to `/rpc`. Production must use the allowlisted handler in `api/rpc.ts`. Write, simulation, batch, and unrelated methods are rejected.

The RPC proxy has no shared serverless rate limit. Process-local memory is not a production limiter.

The quote API withholds a price when DEX Screener reports liquidity below 250 USD. That is a safety floor, not a promise that a market exists.

## What is not live

- Organization applications
- Reviewer workflow
- Website CMS
- Checkout, payment, and token delivery

Those features need production Supabase configuration and unapplied migrations. Do not deploy those API routes until that configuration exists.

## Checks

```sh
npm run check
npm run build
npm run test:rpc
npm run test:public-copy
npx tsx scripts/test-vite-rpc-ingress.ts
npx tsx scripts/test-market-handlers.ts
npx tsx scripts/test-frontend-timeouts.ts
npx tsx scripts/test-terminal-security.ts
```

See `docs/RELEASE-CHECKLIST.md` before any production website release.
