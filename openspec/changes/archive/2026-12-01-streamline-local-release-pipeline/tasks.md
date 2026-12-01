# Tasks

## 1. Retire GitHub Web Deploy Workflow & Preview Channel

- [x] 1.1 Delete `.github/workflows/deploy-web.yml` while retaining `.github/workflows/deploy-sanity.yml`, and verify `.github/workflows/deploy-web.yml` does not exist while `.github/workflows/deploy-sanity.yml` remains intact
- [x] 1.2 Remove `"preview"` channel and `PREVIEW_SITE_URL` handling from `cloudflare.config.ts` (`previewUrls: false`, retaining `workersDev: true`, `DEPLOYMENT_CHANNEL: bindings.text("production")`, unconditional `!/robots.txt`, `!/sitemap.xml`, `!/llms.txt` in `runWorkerFirst`), `next.config.js`, `utils/deployment-channel.ts`, and `utils/server/request-guard.ts`; verify `pnpm exec tsc --noEmit` and `pnpm regression:safe` exit `0`
- [x] 1.3 Update `scripts/migration/validate-env.mjs`, `scripts/migration/check-asset-routing.mjs` (enforcing production-only routing and `llms.txt` bypass coverage without `validateChannel('preview')`), and rename `scripts/migration/check-preview-seo.mjs` to `scripts/migration/check-seo-host.mjs` (updating `"migration:check-seo-host"` in `package.json`) to enforce `previewUrls: false` and canonical `https://inutdesign.com` SEO invariants; verify all three scripts exit `0` when executed directly with `node`
- [x] 1.4 Refresh `artifacts/migration/baseline/env-names.json` and `artifacts/migration/baseline/call-sites.json` via `node scripts/migration/inventory-env.mjs && node scripts/migration/inventory-call-sites.mjs` so retired `PREVIEW_SITE_URL`, workflow, and renamed script references are reconciled, and verify `pnpm migration:check-manifests` exits `0`
- [x] 1.5 Update `.env.example`, `.dev.vars.example`, `README.md`, `docs/operations/cloudflare-release.md`, `docs/operations/cloudflare-operations.md`, and `docs/ANALYTICS_GUIDE.md` to reflect local-only production deployment without `deploy-web.yml`, `INUT_LOCAL_PREBUILT=1`, or preview-channel steps, and verify `rg "deploy-web\.yml|PREVIEW_SITE_URL|DEPLOYMENT_CHANNEL=preview|INUT_LOCAL_PREBUILT|Dispatch a preview|Preview Index Recovery|preview prerequisites" README.md .env.example .dev.vars.example docs/` returns no stale active instructions

## 2. Decouple Static Manifest & Single-Pass Release Preparation

- [x] 2.1 Update `scripts/migration/generate-static-manifest.mjs` to read `rendered` and non-parameterized `skipped` (`reason: "ssr"`) public routes from `dist/server/vinext-prerender.json` by default (`--source=vinext`) with `.next/` fallback (`--source=next`), and update `scripts/migration/test-current-slugs.mjs` to cover both Vinext primary and Next fallback modes; verify `node scripts/migration/test-current-slugs.mjs` exits `0`
- [x] 2.2 Add `migration:prepare-data` in `package.json`, rewire `build:vinext` to call `migration:prepare-data` and `generate-static-manifest.mjs --source=vinext`, pass `--source=next` in `postbuild`, remove `pnpm build` from `release:local`, and enforce `export DEPLOYMENT_CHANNEL=production && ...` across `release:local` (calling `migration:check-seo-host`, `migration:release-manifest`, and `pnpm deploy:vinext --dry-run` without `cross-env`); verify `pnpm lint` and `pnpm exec tsc --noEmit` exit `0`

## 3. Prebuilt-by-Default Deploy Handoff & Release Manifest Freshness

- [x] 3.1 Update `scripts/migration/release-manifest.mjs` to default unset `DEPLOYMENT_CHANNEL` to `"production"`, record `dirty` git worktree boolean alongside `commitSha` (`HEAD`), lockfile/manifest/SEO hashes, and `.cloudflare/` bundle/asset counts (removing `previewVersion` from both the script output and `MigrationManifest` in `scripts/migration/types.ts`, keeping it an immutable pre-deploy snapshot), and wire `pnpm migration:release-manifest` into `release:local` before the `--dry-run` step; verify `pnpm migration:release-manifest` writes valid JSON at `artifacts/migration/release/release-manifest.json`
- [x] 3.2 Refactor `scripts/migration/deploy-vinext.mjs` (using existing `deploy:vinext` script without `deploy:vinext:prebuilt` or `cross-env`) so `pnpm deploy:vinext` defaults unset `DEPLOYMENT_CHANNEL` to `"production"` (rejecting explicit non-`"production"` values), validates `.cloudflare/output/v1/workers/default` and `HEAD` `release-manifest.json` freshness (allowing `dirty: true`), skips the 4 post-build checks unless `--verify` is passed, supports `--rebuild` for `vinext-cloudflare deploy`, and runs `cf deploy --prebuilt` with `stdio: "inherit"` (no stdout parsing or post-deploy manifest mutation); verify `DEPLOYMENT_CHANNEL=preview pnpm deploy:vinext --dry-run` exits non-zero while `pnpm deploy:vinext --dry-run` and `pnpm deploy:vinext --verify --dry-run` exit `0`

## 4. Enhance `inut-cloudflare-local-deploy` Skill & Evals

- [x] 4.1 Update `.agents/skills/inut-cloudflare-local-deploy/SKILL.md` and `.agents/skills/inut-cloudflare-local-deploy/evals/evals.json` to document the single-pass prebuilt `pnpm release:local && pnpm deploy:vinext` flow, refuse preview requests without referencing GitHub workflows (with a corresponding eval case in `evals.json`), enforce pre-flight + `release-manifest.json` + the 5 read-only GET smoke checks (`workers.dev` as fallback only), and retain Free-plan and Worker-only rollback rules; verify `validateArchitecture` reports zero errors for `inut-cloudflare-local-deploy` (excluding pre-existing repo-wide `expectedSkills` / `migrate-to-vinext` drift in `validate-ai-config.mjs`) and `evals.json` parses cleanly

## 5. End-to-End Pipeline Integration Verification

- [x] 5.1 Execute `pnpm release:local` end-to-end (without running a live Cloudflare deploy) and verify build-time data generators run once, `next build` is not invoked, `artifacts/migration/release/release-manifest.json` matches `HEAD`, and `cf deploy --prebuilt --dry-run` exits `0`

## Workflow follow-up

- Sync specs and archive `streamline-local-release-pipeline` via `/openspec-archive-change` after implementation and verification pass.
