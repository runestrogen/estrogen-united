# Estrogen United public site

This repository branch publishes the Estrogen United website at `https://estrogen-united.vercel.app`.

- Name: Estrogen United
- Token: ESTR
- Tagline: A Community Reunited.

The public site explains the community mission, token transparency, organization-support plans, mining research status, relaunch preparation, and a quote-only ESTR page. Checkout, the website CMS, organization applications, and the reviewer workflow are not live. No coordinated token relaunch has been published.

## Local commands

```sh
npm install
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
npm run preview
```

The public terminal posts read-only JSON-RPC to `/rpc`. Production rewrites that path to `api/rpc.ts`.

Copy `.env.example` only if you are working on unpublished server features. Do not print secret values. Production currently has no Supabase environment variables, so CMS and organization APIs stay undeployed.

See `docs/PUBLIC-SITE.md`, `docs/RELEASE-CHECKLIST.md`, and `docs/PRODUCTION-VERIFY.md`.
