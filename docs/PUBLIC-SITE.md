# Estrogen United public site

This note covers the public website only. It does not authorize token, wallet, or database changes.

## Public pages

- `/` homepage
- `/about.html`
- `/litepaper.html`
- `/organizations.html`
- `/terminal.html`
- `/buy.html` quote page; checkout is not enabled
- `/faq.html` frequently asked questions
- `/mining.html` mining research status; no live mining network
- `/relaunch.html` relaunch preparation; no relaunch has been published
- `/404.html` branded not-found page for unknown addresses
- `/og.png` social preview image
- `/favicon.svg` site icon

`dashboard/public/Neon ESTR Estrogen United Token.png` is an unused 1.5 MB image that Vite copies into the public build. It is left in place. The social preview is `/og.png`.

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

The quote API withholds a price when DEX Screener lists no pair or reports liquidity below 250 USD. That is a safety floor, not a promise that a market exists.

The on-chain metadata name is Estrogen United. The public pages should use that name.

The terminal does not publish a holder count. Public Solana RPC currently rate-limits `getTokenLargestAccounts`, so holder inspection stays on Solana Explorer.

## What is not live

- Organization applications
- Reviewer workflow
- Website CMS
- Checkout, payment, and token delivery

Those features need production Supabase configuration and unapplied migrations. Do not deploy those API routes until that configuration exists.

## Checks

A clean clone needs the committed `tsconfig.json`. The repository ignore rule for `*.json` previously kept that file out of git, so `npm run check` could not typecheck a fresh checkout. The committed config does not set `"types": ["node"]`, because Vercel function compilation could not see `@types/node` and logged TS2688 even though the API routes still deployed.

```sh
npm run check
npm run build
npm run test:rpc
npm run test:public-copy
npm run test:headers
npm run test:wallet
npm run test:terminal
npm run test:market
npm run test:timeouts
npm run test:vite-rpc
```

See `docs/RELEASE-CHECKLIST.md` before any production website release.
