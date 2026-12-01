# Spec Brief — Task 3: Local Release Pipeline & `inut-cloudflare-local-deploy` Skill

> **Status**: Draft brief for `/opsx:propose`
> **Target Change Name**: `streamline-local-release-pipeline`

## 1. Context & Problem

Production deployments are executed exclusively from the local machine (`pnpm release:local` + `pnpm deploy:vinext`). Currently, the local release flow has significant duplication and a broken/wasteful prebuilt handoff, while `.github/workflows/deploy-web.yml` is unused and out of sync with actual operations.

### Current Bottlenecks & Bugs Found in Repo

1. **Full double build & duplicate pre-generators in `release:local`**:
   - `pnpm build` runs `validate-env.mjs --stage=build`, `migration:current-slugs` (Sanity live fetch), `migration:blog-data`, `migration:search-index` (Sanity fetch), `migration:responsive-cards` (`sharp` AVIF resizing), `next build`, and `postbuild` (`next-sitemap`, `generate-static-manifest.mjs`, `verify-seo.mjs`).
   - `pnpm build:vinext` then runs **all 5 generators again** (`validate-env`, `current-slugs`, `blog-data`, `search-index`, `responsive-cards`), plus `migration:seo` (overwriting `sitemap.xml`/`robots.txt` and re-running `verify-seo.mjs`), plus `generate-static-manifest.mjs` again.
2. **`generate-static-manifest.mjs` couples to `.next/`**:
   - Currently reads `.next/server/pages-manifest.json` and `.next/prerender-manifest.json`, which is the main reason `next build` is still coupled into the Vinext release path.
3. **Live deploy rebuilds instead of using prebuilt output**:
   - `.agents/skills/inut-cloudflare-local-deploy/SKILL.md` tells the agent to run `pnpm release:local && pnpm deploy:vinext` **without** `INUT_LOCAL_PREBUILT=1`.
   - In `scripts/migration/deploy-vinext.mjs`, omitting `INUT_LOCAL_PREBUILT=1` runs `vinext-cloudflare deploy`, triggering a fresh rebuild instead of deploying the gate-verified `.cloudflare/` artifact via `cf deploy --prebuilt`.
   - When `INUT_LOCAL_PREBUILT=1` *is* set, `deploy-vinext.mjs` re-runs 4 checks (`check-prerender-routes.mjs`, `check-asset-routing.mjs`, `check-prerender-output.mjs`, `generate-static-manifest.mjs`) that already ran at the end of `build:vinext`.
4. **`DEPLOYMENT_CHANNEL=production` scope**:
   - `release:local` only sets `DEPLOYMENT_CHANNEL=production` on the final `--dry-run` step, not on `build` / `build:vinext`.
5. **Stale `.github/workflows/deploy-web.yml`**:
   - Unused GitHub Actions workflow that runs `release:local` + an extra `vinext-cloudflare deploy --dry-run`, and whose `deploy` job doesn't even pass prebuilt artifacts or pre-generators.

## 2. Decisions Locked In

- **Remove `.github/workflows/deploy-web.yml`** (and clean up stale references in `docs/operations/cloudflare-release.md` and `SKILL.md`).
- **Enhance `inut-cloudflare-local-deploy` skill** (`.agents/skills/inut-cloudflare-local-deploy/SKILL.md` and `evals/evals.json` if needed) + `package.json` / `scripts/migration/*` so local production release & deploy is fast, single-pass, and deploys the exact verified prebuilt artifact.

## 3. Detailed Requirements

### R1. Retire `.github/workflows/deploy-web.yml`

- Delete `.github/workflows/deploy-web.yml`.
- Update `docs/operations/cloudflare-release.md` to remove instructions for dispatching `deploy-web.yml` and reflect local-only production release.

### R2. Deduplicate Pre-Build Generators & Decouple `next build`

- Extract a single shared pre-build data step (e.g., `prebuild:data` / `migration:prepare-data` running `validate-env --stage=build`, `current-slugs`, `blog-data`, `search-index`, `responsive-cards`, `migration:seo`) so `release:local` runs them **once**, not twice.
- Decouple `scripts/migration/generate-static-manifest.mjs` from `.next/` (read from Vinext build output `dist/server/vinext-prerender.json` / `prerender-route-inventory.json` instead of `.next/server/pages-manifest.json` & `.next/prerender-manifest.json`), **or** clearly separate `next build` into an optional `build:next:parity` script that does **not** block `release:local`.
- Ensure `release:local` sets `DEPLOYMENT_CHANNEL=production` for the full pipeline (not only the final `--dry-run`).
- Keep `pnpm build` working standalone for local Next.js dev/parity if needed.

### R3. Fix Prebuilt Deploy Handoff (`deploy-vinext.mjs` & `package.json`)

- Ensure the live deploy step after `release:local` deploys the exact prebuilt `.cloudflare/` output (`INUT_LOCAL_PREBUILT=1` -> `cf deploy --prebuilt`) rather than rebuilding via `vinext-cloudflare deploy`.
- Add a clear script (e.g. `deploy:vinext:prebuilt` or smart default in `deploy-vinext.mjs` / `SKILL.md`) and avoid redundant re-runs of checks already guaranteed by `build:vinext` unless `--verify` is passed or `.cloudflare/` is missing/stale.
- Integrate `pnpm migration:release-manifest` cleanly into `release:local` (or post-deploy evidence capture) so commit + build/release metadata is recorded in `artifacts/migration/release/release-manifest.json`.

### R4. Enhance `.agents/skills/inut-cloudflare-local-deploy/SKILL.md`

- Update the canonical release + deploy command sequence to use the streamlined `release:local` + prebuilt deploy command (`INUT_LOCAL_PREBUILT=1`).
- Remove the stale reference to "the GitHub preview workflow" (`deploy-web.yml`).
- Tighten pre-flight checks (clean/recorded git state, `pnpm --version`, `cf auth whoami`, `DEPLOYMENT_CHANNEL=production`, `NEXT_PUBLIC_SITE_URL=https://inutdesign.com`) and post-deploy smoke checks (`/`, `www`, `/search`, `/san-pham/lighters`, `/creativa`, plus `release-manifest.json` evidence).
- Keep rollback and Cloudflare Free-plan safety rules intact; verify `evals/evals.json` stays aligned with the updated skill instructions.

## 4. Verification & Acceptance Criteria

- `.github/workflows/deploy-web.yml` is removed and no active docs/skills instruct users to dispatch it.
- `pnpm release:local` runs pre-build generators (`current-slugs`, `blog-data`, `search-index`, `responsive-cards`, `seo`) **once** instead of twice, and passes all gates (`lint`, `tsc --noEmit`, `build:vinext`, `regression:safe`, `check-secrets`, `check-worker-graph`, `check-manifests`, `check-preview-seo`, prebuilt `--dry-run`).
- Live deploy command in `SKILL.md` uses the prebuilt `.cloudflare/` output (`cf deploy --prebuilt`) without triggering a second build.
- `pnpm exec tsc --noEmit` and `rtk proxy bash scripts/validate-ai-config.sh` (or `bash scripts/validate-ai-config.sh`) pass after skill updates.
