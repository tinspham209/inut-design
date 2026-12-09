# Project conventions

Next.js 15 (`15.5.29`) Pages Router running on Vinext (`1.4.6`) + Vite (`8.3.0`)
and deployed to Cloudflare Workers (`cloudflare.config.ts` + `cf` CLI), React 19
(`19.3.1`), TypeScript `strict: false`, MUI v5, Framer Motion, `@sanity/client`
v7, Zustand + selected localStorage persistence.
Use `pnpm` (`packageManager` in `package.json`, currently `pnpm@11.5.3`).
Node baseline is authoritative from `package.json` `engines` (`>=22.0.0 <26.0.0`).

Inspect dependencies and consumers before small incremental edits. Reuse
`api-client/*` wrappers rather than direct page fetches; preserve client/cache
strategy, targeted result shapes, SSG `getStaticProps`, and
`Component.Layout = MainLayout`. Preserve loading/empty states, SEO, navigation,
click tracking, `@/` imports, and existing component organization. Avoid broad
formatting churn, strict-only refactors, new state libraries or styling paradigms.

Data flows from Sanity via wrappers to pages; Zustand stores client state;
checkout writes via server API routes then displays confirmation. Protect those
contracts and surface risks early. Report changes, rationale, verification,
remaining manual QA and optional follow-ups concisely.

Use `sanityImageUrl()` / presets from `api-client/sanity-image.ts`. External
image domains must remain compatible with `next.config.js`.

## Environment and secrets

Check `.env.example` and whether root `.env` exists when a task requires config.
For a new required variable, use a placeholder if `.env` is absent and report it;
never overwrite secrets or modify environment files for unrelated tasks.
Sanity keys: `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET`,
`SANITY_TOKEN` (server/Worker secret only). Analytics keys:
`NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_ENABLE_UMAMI`,
`NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `NEXT_PUBLIC_UMAMI_HOST_URL`. Social/chat:
`NEXT_PUBLIC_FACEBOOK_PAGE_ID`, `NEXT_PUBLIC_ENABLE_FB_CHAT`.
Keychain builder AI background removal (`NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED`)
is intentionally `"false"` in production (AGPL-3.0 / worker-graph gate); do not
enable it without owner approval.
Legacy notification config included `NEXT_PUBLIC_*` tokens; do not perpetuate
public secret exposure in new code. Production Worker secrets are managed via
Cloudflare secrets (`SANITY_TOKEN`, `TELEGRAM_*`, `CREATIVA_*`, `SPX_SYNC_*`).
Never hardcode project IDs, datasets, or tokens.

## Verification

Code: `pnpm lint` → `pnpm exec tsc --noEmit` → `pnpm build:vinext` (or
`pnpm release:local` for production release) when runtime/routing is affected →
touched flow QA in browser (`vite dev --host 127.0.0.1 --port <port>` +
`agent-browser`). Check compile diagnostics and run `pnpm regression:safe` /
`pnpm test:unit` as applicable. Customization: `bash scripts/validate-ai-config.sh`;
prose: writer scoped validator (`validate-blog.mjs`). Never claim a parse check
proves rendered UI.
