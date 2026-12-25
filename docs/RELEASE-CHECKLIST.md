# ESTR public-site release checklist

This checklist covers a website release only. It does not authorize token, wallet, treasury, or database changes.

## Include

- Hardened `api/rpc.ts` and its helpers
- Public pages: home, about, litepaper, organizations, terminal, buy quote, FAQ, mining research, relaunch preparation, and the branded 404 page
- Quote APIs `api/estr-price.ts` and `api/estr-inventory.ts`
- Security headers, robots.txt, sitemap.xml, `/og.png`, and `/favicon.svg`
- Vite `/rpc` plugin so local preview matches the allowlist

## Exclude

- Admin CMS pages and APIs
- Organization, reviewer, and site-content APIs
- Supabase migrations
- `update-estr-metadata.mjs`
- Unrelated local files such as `watch_*`
- Unused Turnkey or CMS dependencies

## Gates

- `npm run check`, `npm run build`, RPC tests, Vite ingress tests, and public copy tests pass
- Release RPC rejects `getHealth`, `sendTransaction`, `simulateTransaction`, and batch requests
- Production RPC must reject write, simulation, batch, GET, and oversized requests
- Production Vercel project has no Supabase environment variables, so CMS APIs stay undeployed
- Shared serverless RPC rate limiting is still absent
- After deploy, verify the live domain, live RPC allowlist, and that the deployed commit matches

## Not live after this website release

- Organization applications and reviewer workflow
- Website CMS
- Checkout, payment, and token delivery
