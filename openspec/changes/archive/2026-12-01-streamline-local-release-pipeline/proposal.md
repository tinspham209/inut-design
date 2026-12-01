# Proposal

## Why

Production deployments for INUT Design run exclusively from the local machine, yet `pnpm release:local` currently executes every build-time data generator twice, runs a full redundant `next build` alongside `build:vinext`, and hands off to a `pnpm deploy:vinext` default that triggers a fresh unverified rebuild instead of deploying the gate-verified `.cloudflare/` bundle. At the same time, the unused `.github/workflows/deploy-web.yml` workflow and `DEPLOYMENT_CHANNEL=preview` / `PREVIEW_SITE_URL` branches add stale operational complexity across configs, gates, runbooks, and the `inut-cloudflare-local-deploy` skill.

## What Changes

- **Retire GitHub Actions web deploy & preview channel (`R1` + preview cleanup)**:
  - **BREAKING** (operational tooling): Delete `.github/workflows/deploy-web.yml` (retaining `.github/workflows/deploy-sanity.yml`) and remove the `"preview"` deployment channel and `PREVIEW_SITE_URL` / `CLOUDFLARE_PREVIEW_VERSION` handling from `cloudflare.config.ts` (setting `previewUrls: false`, retaining `workersDev: true` for Worker fallback checks, hardcoding `DEPLOYMENT_CHANNEL: bindings.text("production")`, and enabling unconditional Static Assets bypass for `/robots.txt`, `/sitemap.xml`, `/llms.txt`), `next.config.js`, `utils/deployment-channel.ts`, `utils/server/request-guard.ts`, `.env.example`, `.dev.vars.example`, and `scripts/migration/*` (`validate-env.mjs`, `check-asset-routing.mjs`, renaming `check-preview-seo.mjs` to `check-seo-host.mjs` / `migration:check-seo-host`, `release-manifest.mjs`, `deploy-vinext.mjs`), while retaining `"development" | "production" | "test"` for local dev and test harnesses.
  - Refresh `artifacts/migration/baseline/env-names.json` and `artifacts/migration/baseline/call-sites.json` via `inventory-env.mjs` and `inventory-call-sites.mjs` so retired `PREVIEW_SITE_URL`, workflow, and renamed script references stay reconciled with `migration:check-manifests`.
  - Update `README.md`, `docs/operations/cloudflare-release.md`, `docs/operations/cloudflare-operations.md`, and `docs/ANALYTICS_GUIDE.md` to reflect the local-only production release flow without GitHub Actions dispatch, `INUT_LOCAL_PREBUILT=1`, or preview-channel steps.
- **Single-pass pre-build data preparation & `next build` decoupling (`R2`)**:
  - Extract a shared `migration:prepare-data` script (`validate-env --stage=build`, `migration:current-slugs`, `migration:blog-data`, `migration:search-index`, `migration:responsive-cards`, `migration:seo`) so `release:local` and `build:vinext` execute Sanity fetches, Sharp AVIF generation, and SEO generation once instead of twice.
  - Decouple `scripts/migration/generate-static-manifest.mjs` from `.next/` by reading Vinext's `dist/server/vinext-prerender.json` (`rendered` plus non-parameterized `skipped` SSR public routes) by default, with fallback to `.next/server/pages-manifest.json` + `.next/prerender-manifest.json` when invoked from standalone `pnpm build` (`--source=next` or when only `.next/` is present); update `scripts/migration/test-current-slugs.mjs` accordingly.
  - Remove `pnpm build` (`next build`) from `release:local` and scope `DEPLOYMENT_CHANNEL=production` across the entire `release:local` pipeline, while keeping standalone `pnpm build` working for optional Next.js parity checks.
- **Prebuilt-by-default Cloudflare deploy handoff & release manifest freshness (`R3`)**:
  - **BREAKING** (CLI script default): Change `pnpm deploy:vinext` (`scripts/migration/deploy-vinext.mjs`) to default to prebuilt production deployment (`cf deploy --prebuilt` with `DEPLOYMENT_CHANNEL` defaulting to `"production"` when unset and rejecting non-`"production"` values); require `--rebuild` to run `vinext-cloudflare deploy`.
  - Run `pnpm migration:release-manifest` at the end of `release:local` (recording `commitSha`, `dirty` worktree boolean, lockfile/artifact hashes, and bundle metadata in `artifacts/migration/release/release-manifest.json` without blocking dirty worktrees or retaining `previewVersion`).
  - Have prebuilt `deploy-vinext.mjs` validate `.cloudflare/` output + `release-manifest.json` presence and `HEAD` `commitSha` match in milliseconds, skipping the 4 redundant post-build checks already guaranteed by `build:vinext` unless `--verify` is passed, and keep `stdio: "inherit"` so `cf` output (including any deployed version ID) prints directly to the terminal without mutating the immutable pre-deploy manifest.
- **Enhance `inut-cloudflare-local-deploy` skill & evals (`R4`)**:
  - Update `.agents/skills/inut-cloudflare-local-deploy/SKILL.md` and `evals/evals.json` to remove stale GitHub preview workflow instructions, enforce pre-flight checks (`pnpm 11.5.3`, `cf auth whoami`, `DEPLOYMENT_CHANNEL=production`, `NEXT_PUBLIC_SITE_URL=https://inutdesign.com`, recorded git commit/status preserving unrelated dirty files), run the single-pass `release:local` + prebuilt deploy flow, verify `release-manifest.json` evidence, and execute read-only post-deploy smoke checks while preserving Free-plan and Worker-only rollback guardrails.

## Capabilities

### New Capabilities
- `local-cloudflare-release-pipeline`: Local production release gate orchestration, single-pass build-time data preparation, Vinext-first static route manifest reconciliation (with standalone Next.js fallback), prebuilt Cloudflare Worker deployment with commit/manifest freshness guards, and guarded operator/agent release workflow (`inut-cloudflare-local-deploy`).

### Modified Capabilities
- `cloudflare-static-asset-routing`: Retire the `Preview SEO controls cover static SEO files` requirement now that the preview deployment channel is removed, serving `/robots.txt`, `/sitemap.xml`, and `/llms.txt` unconditionally through production Static Assets bypass rules while retaining production canonical host verification.

## Impact

- **Workflows, Env Templates & Config**: `.github/workflows/deploy-web.yml` (deleted; `.github/workflows/deploy-sanity.yml` retained), `package.json`, `cloudflare.config.ts`, `next.config.js`, `.env.example`, `.dev.vars.example`.
- **Runtime Guards & Utilities**: `utils/deployment-channel.ts`, `utils/server/request-guard.ts`.
- **Migration & Release Scripts**: `scripts/migration/generate-static-manifest.mjs`, `scripts/migration/deploy-vinext.mjs`, `scripts/migration/release-manifest.mjs`, `scripts/migration/types.ts`, `scripts/migration/validate-env.mjs`, `scripts/migration/check-asset-routing.mjs`, `scripts/migration/check-preview-seo.mjs` (renamed to `scripts/migration/check-seo-host.mjs`), `scripts/migration/test-current-slugs.mjs`.
- **Baseline & Release Artifacts**: `artifacts/migration/baseline/env-names.json` and `artifacts/migration/baseline/call-sites.json` (refreshed), `artifacts/migration/release/release-manifest.json` (immutable pre-deploy schema extended with `dirty` worktree boolean; `previewVersion` removed).
- **AI Skill & Docs**: `.agents/skills/inut-cloudflare-local-deploy/SKILL.md`, `.agents/skills/inut-cloudflare-local-deploy/evals/evals.json`, `README.md`, `docs/operations/cloudflare-release.md`, `docs/operations/cloudflare-operations.md`, `docs/ANALYTICS_GUIDE.md`.
