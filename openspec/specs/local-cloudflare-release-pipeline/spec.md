# local-cloudflare-release-pipeline Specification

## Purpose

Defines the guarded local-only production release gate, single-pass build preparation, static route manifest reconciliation, and prebuilt Cloudflare Worker deployment contract for INUT Design.

## Requirements

### Requirement: Single-pass local production release gate
The local production release command SHALL execute build-time data preparation, Vinext compilation, static/prerender verification, safe regressions, security/manifest/SEO gates, release-manifest capture, and prebuilt deploy dry-run under `DEPLOYMENT_CHANNEL=production` in a single pass without running `next build`.

#### Scenario: Release gate runs build-time generators once
- **WHEN** an operator runs `pnpm release:local`
- **THEN** environment validation, current Sanity slug capture, blog data generation, search index generation, responsive card image generation, and SEO artifact generation each execute once during the pipeline
- **AND** `DEPLOYMENT_CHANNEL=production` is active across the build, gate, manifest, and `--dry-run` stages without invoking `next build`

#### Scenario: Release gate fails fast before dry-run or live deploy
- **WHEN** any lint, type-check, Vinext build, prerender check, safe regression, secret scan, Worker graph check, manifest check, or SEO check fails during `pnpm release:local`
- **THEN** the command exits non-zero immediately without completing the release manifest or prebuilt deploy dry-run

### Requirement: Static route manifest reconciliation across Vinext and standalone Next builds
Static route manifest reconciliation SHALL validate all expected public non-parameterized routes and validated Sanity slug paths against Vinext prerender output by default, while supporting fallback reconciliation against `.next/` manifests during standalone `pnpm build`.

#### Scenario: Vinext build reconciles rendered and SSR public routes
- **WHEN** static manifest reconciliation runs after a Vinext build (or with `--source=vinext`)
- **THEN** it reconciles `rendered` routes and non-parameterized `skipped` SSR public routes from `dist/server/vinext-prerender.json` against baseline public routes plus `current-slugs.json` without requiring `.next/` to exist

#### Scenario: Standalone Next.js build reconciles via fallback
- **WHEN** static manifest reconciliation runs from standalone `pnpm build` (`--source=next` or when only `.next/` manifests exist)
- **THEN** it reconciles `.next/server/pages-manifest.json` and `.next/prerender-manifest.json` against the same expected public route inventory and exits `0` when zero paths are missing or unexpected

#### Scenario: Stale build or invalid slug inventory fails reconciliation
- **WHEN** `current-slugs.json` fails validation or the generated route set misses or adds any public route relative to baseline routes plus `current-slugs.json`
- **THEN** static manifest reconciliation writes a failing report and exits non-zero

### Requirement: Prebuilt-by-default Cloudflare Worker deployment with freshness guard
The Cloudflare deployment command (`pnpm deploy:vinext`) SHALL deploy the prebuilt `.cloudflare/` Worker bundle in production mode by default without rebuilding, requiring a matching `HEAD` release manifest, and SHALL rebuild only when `--rebuild` is explicitly passed.

#### Scenario: Default deploy ships verified prebuilt bundle without redundant checks
- **WHEN** an operator runs `pnpm deploy:vinext` after `pnpm release:local` on the same `HEAD` commit
- **THEN** the command defaults unset `DEPLOYMENT_CHANNEL` to `production` (rejecting any non-`production` value), verifies `.cloudflare/` output and `artifacts/migration/release/release-manifest.json` match `HEAD`, skips re-running the post-build static checks by default, and executes `cf deploy --prebuilt` with inherited terminal output

#### Scenario: Verify flag re-runs post-build static checks before prebuilt deploy
- **WHEN** an operator runs `pnpm deploy:vinext --verify`
- **THEN** the command re-runs prerender route, asset routing, prerender output, and static manifest checks before invoking `cf deploy --prebuilt`

#### Scenario: Missing build output or mismatched HEAD blocks prebuilt deploy
- **WHEN** `.cloudflare/` output or `release-manifest.json` is missing, or `release-manifest.json` records a `commitSha` different from current `HEAD`
- **THEN** prebuilt deployment aborts with a non-zero exit code before calling Cloudflare

#### Scenario: Dirty worktree is recorded without blocking release or deploy
- **WHEN** `pnpm release:local` and subsequent prebuilt deployment run with uncommitted local files in the git worktree
- **THEN** `release-manifest.json` records `dirty: true` alongside `commitSha` without committing unrelated files or blocking deployment

#### Scenario: Explicit rebuild flag invokes full Vinext Cloudflare deploy
- **WHEN** an operator explicitly passes `--rebuild` to `pnpm deploy:vinext`
- **THEN** the command delegates to `vinext-cloudflare deploy` instead of `cf deploy --prebuilt`

### Requirement: Local-only production release governance and agent workflow
Production web releases SHALL operate exclusively through the local guarded workflow without GitHub Actions web deploy workflows or a `preview` deployment channel, while preserving Sanity Studio workflows, Free-plan safeguards, read-only post-deploy smoke checks, and Worker-only rollback rules.

#### Scenario: GitHub Actions web deploy and preview channel are retired
- **WHEN** repository workflows, runtime/build configs, env templates, operator docs, and migration gates are inspected
- **THEN** `.github/workflows/deploy-web.yml` does not exist, `.github/workflows/deploy-sanity.yml` remains intact, `cloudflare.config.ts` sets `previewUrls: false` while retaining `workersDev: true`, `.env.example`, `.dev.vars.example`, and `README.md` contain no `DEPLOYMENT_CHANNEL=preview` or `PREVIEW_SITE_URL` instructions, and neither `DEPLOYMENT_CHANNEL=preview` nor `PREVIEW_SITE_URL` is accepted as an active deployment channel

#### Scenario: Agent release workflow enforces pre-flight, prebuilt deploy, and read-only smoke checks
- **WHEN** an operator or agent executes the `inut-cloudflare-local-deploy` skill for a production release
- **THEN** it verifies `pnpm 11.5.3` and `cf auth whoami`, preserves unrelated worktree changes, runs `pnpm release:local` followed by prebuilt `pnpm deploy:vinext`, refuses preview-channel requests, verifies HTTP `200` on `/`, `www`, `/search`, `/san-pham/lighters`, and `/skin`, verifies HTTP `301` from normalized legacy storefront page URLs on the canonical HTTPS origin to their matching Skin destinations, performs smoke checks without production writes, and preserves Cloudflare Free-plan and Worker-only rollback rules
