# Design

## Context

See `proposal.md` (`Why`) for motivation and `specs/` for behavioral contracts.

Currently, `package.json` wires two overlapping build chains inside `pnpm release:local`:
1. `pnpm build` runs 5 data/asset steps (`validate-env --stage=build`, `migration:current-slugs`, `migration:blog-data`, `migration:search-index`, `migration:responsive-cards`), `next build`, and `postbuild` (`next-sitemap`, `generate-static-manifest.mjs`, `verify-seo.mjs`).
2. `pnpm build:vinext` immediately repeats those 5 steps plus `migration:seo` (overwriting `public/sitemap.xml` and `public/robots.txt`), `build-vinext-stable.mjs`, `check-prerender-output.mjs`, and `generate-static-manifest.mjs` again.
3. `scripts/migration/generate-static-manifest.mjs` hardcodes `.next/server/pages-manifest.json` and `.next/prerender-manifest.json`, which was the sole remaining coupling keeping `next build` inside `release:local`. Inspection of `dist/server/vinext-prerender.json` confirms it contains all 699 `rendered` concrete routes plus 13 `skipped` (`reason: "ssr"`) routes (11 non-parameterized public SSR routes + 2 `:slug` templates) and 18 `skipped` (`reason: "api"`) routes — reconciling 710/710 public paths (`0 missing, 0 unexpected`) against `artifacts/migration/baseline/routes.json` + `current-slugs.json`.
4. `scripts/migration/deploy-vinext.mjs` defaults to `vinext-cloudflare deploy` (triggering a fresh rebuild) whenever `INUT_LOCAL_PREBUILT=1` is omitted, and re-runs 4 post-build scripts even when `INUT_LOCAL_PREBUILT=1` is set.
5. `DEPLOYMENT_CHANNEL=preview` and `PREVIEW_SITE_URL` span `.github/workflows/deploy-web.yml`, `cloudflare.config.ts`, `next.config.js`, `utils/deployment-channel.ts`, `utils/server/request-guard.ts`, migration scripts, and `artifacts/migration/baseline/env-names.json`, even though production cutover is complete and web deployments are strictly local-only.

## Goals / Non-Goals

**Goals:**
- Cut `release:local` execution to a single data-prep + Vinext build pass with `DEPLOYMENT_CHANNEL=production` active end-to-end.
- Make prebuilt deployment (`cf deploy --prebuilt`) the safe default for `pnpm deploy:vinext` without redundant gate re-runs.
- Preserve standalone `pnpm build` (Next.js) for optional local parity debugging without coupling it into `release:local`.
- Completely remove `.github/workflows/deploy-web.yml` and the `preview` channel across configs, env templates, runtime utilities, gates, manifests, runbooks, and `inut-cloudflare-local-deploy`.

**Non-Goals:**
- Retiring `.github/workflows/deploy-sanity.yml` (Sanity Studio deployment remains separate).
- Removing `"development"` or `"test"` channels from `utils/deployment-channel.ts` / `utils/server/request-guard.ts` (`runtime-api-harness.mjs` and localhost dev rely on them).
- Disabling `workersDev` (`cloudflare.config.ts` retains `workersDev: true` for fallback verification; only `previewUrls: false` is disabled).
- Uninstalling `next` or `next-sitemap` (standalone Next.js dev/build parity remains available).
- Modifying Cloudflare DNS, custom-domain bindings, Worker secrets, or the Workers Free-plan posture, or auto-editing untracked local `.env` files.

## Decisions

### 1. Extract `migration:prepare-data` and drop `next build` from `release:local`
- **Choice**: Define `"migration:prepare-data": "node scripts/migration/validate-env.mjs --stage=build && pnpm migration:current-slugs && pnpm migration:blog-data && pnpm migration:search-index && pnpm migration:responsive-cards && pnpm migration:seo"` in `package.json`.
  - `build:vinext` runs `check-prerender-routes.mjs`, `test-deployed-paths.mjs`, `pnpm migration:prepare-data`, `check-asset-routing.mjs`, `build-vinext-stable.mjs`, `check-prerender-output.mjs`, and `node scripts/migration/generate-static-manifest.mjs --source=vinext`.
  - `release:local` exports `DEPLOYMENT_CHANNEL=production` for the entire POSIX shell subshell (avoiding `cross-env`, which is not installed, and avoiding prefix-only `VAR=val cmd1 && cmd2` which would not apply past `cmd1`): `export DEPLOYMENT_CHANNEL=production && pnpm install --frozen-lockfile && pnpm lint && pnpm exec tsc --noEmit && pnpm build:vinext && pnpm regression:safe && pnpm migration:check-secrets --require-build && pnpm migration:check-worker-graph --require-build && pnpm migration:check-manifests && pnpm migration:check-seo-host && pnpm migration:release-manifest && pnpm deploy:vinext --dry-run`. (`regression:safe` continues overriding `DEPLOYMENT_CHANNEL=test` internally inside `runtime-api-harness.mjs`.)
  - Standalone `pnpm build` keeps `validate-env`, `current-slugs`, `blog-data`, `search-index`, `responsive-cards`, `next build`, and `postbuild` (`next-sitemap`, `generate-static-manifest.mjs --source=next`, `verify-seo.mjs`).
- **Rationale**: Eliminates duplicate Sanity API fetches, duplicate Sharp AVIF encoding, and an entire redundant `next build` (~50% wall-time reduction) while keeping `pnpm build` intact for local parity.
- **Alternatives considered**:
  - *Keep `next build` inside `release:local`*: Rejected; production runs on Vinext/Cloudflare Workers, and `lint` + `tsc --noEmit` + `build:vinext` + `regression:safe` already validate all routes and APIs.
  - *Remove `generate-static-manifest.mjs` from Next `postbuild`*: Rejected; keeping `--source=next` fallback preserves standalone `pnpm build` parity at near-zero code cost.

### 2. Dual-source `generate-static-manifest.mjs` (Vinext primary, Next fallback)
- **Choice**: Update `scripts/migration/generate-static-manifest.mjs` to accept `--source=vinext` | `--source=next` (defaulting to `vinext` when `dist/server/vinext-prerender.json` exists, else falling back to `next` if `.next/server/pages-manifest.json` exists):
  - **Vinext mode**: Reads `dist/server/vinext-prerender.json` and collects `(route.status === "rendered" || (route.status === "skipped" && route.reason === "ssr"))` entries mapped via `route.path ?? route.route`, filtering out `:param` / `[param]`, `/api/*`, and internal `/404`, `/500`, `/_app`, `/_document`, `/_error` paths.
  - **Next fallback mode**: Retains existing `.next/server/pages-manifest.json` + `.next/prerender-manifest.json` logic.
  - Update `scripts/migration/test-current-slugs.mjs` to exercise the default Vinext `dist/server/vinext-prerender.json` fixture (plus `--source=next` fallback coverage).
- **Rationale**: Reconciles the exact same 710 expected public paths directly from Vinext output without `.next/`, while preserving backward compatibility for standalone `pnpm build`.
- **Alternatives considered**:
  - *Derive routes only from `prerender-route-inventory.json`*: Rejected because static source inventory does not prove the build actually emitted the routes into `dist/server/vinext-prerender.json`.

### 3. Prebuilt-by-default `deploy-vinext.mjs` with `HEAD` manifest freshness
- **Choice**:
  - Extend `scripts/migration/release-manifest.mjs` to default `DEPLOYMENT_CHANNEL` to `"production"` when unset, record `dirty: Boolean(git status --porcelain)` alongside `commitSha` (`HEAD`), lockfile hash, manifest/SEO hashes, and `.cloudflare/output/v1/workers/default` bundle/asset counts, and remove `previewVersion` (also removing `previewVersion` from `MigrationManifest` in `scripts/migration/types.ts`). Keep `release-manifest.json` as an immutable pre-deploy build/gate snapshot.
  - Refactor `scripts/migration/deploy-vinext.mjs` (invoked via existing `"deploy:vinext": "node scripts/migration/deploy-vinext.mjs"` — no `deploy:vinext:prebuilt` alias or `cross-env` needed):
    - Default mode: defaults unset `DEPLOYMENT_CHANNEL` to `"production"` (rejecting any explicit non-`"production"` value), checks `.cloudflare/output/v1/workers/default` and `artifacts/migration/release/release-manifest.json` exist, verifies `manifest.commitSha === currentHeadSha` (allowing `dirty: true` without failing), skips the 4 post-build checks unless `--verify` is passed, strips wrapper-only flags (`--verify`, `--prebuilt`) before forwarding remaining args (such as `--dry-run`) to `pnpm exec cf deploy --prebuilt` with `stdio: "inherit"` so `cf` terminal output (including any version ID) streams directly to the operator/agent without stdout scraping or post-deploy manifest mutation.
    - Explicit `--rebuild` mode (stripped before forwarding): delegates to `pnpm exec vinext-cloudflare deploy`.
- **Rationale**: Prevents accidental unverified rebuilds when operators run `pnpm release:local && pnpm deploy:vinext` from muscle memory, avoids re-running 4 checks twice during `release:local` + live deploy, blocks deploying stale `.cloudflare/` artifacts after a `git commit`/`checkout`, avoids fragile stdout regex scraping against an RC CLI (`cf`), and preserves the workflow rule allowing unrelated uncommitted local files.
- **Alternatives considered**:
  - *Keep `pnpm deploy:vinext` as rebuild and add `deploy:vinext:prebuilt`*: Rejected; muscle memory and external notes calling `pnpm deploy:vinext` would silently trigger unverified rebuilds, and adding an alias on top of a prebuilt default is redundant.
  - *Parse `cf deploy --prebuilt` stdout to write `productionVersion` back into `release-manifest.json`*: Rejected; requires piping stdout (losing TTY formatting), couples to RC CLI output text, and contradicts keeping `release-manifest.json` an immutable pre-deploy snapshot.
  - *Hard-fail on dirty git worktree*: Rejected; operators routinely keep unrelated local files (e.g., briefs/notes) in the worktree during local releases, which `dirty: true` audits transparently.

### 4. Full retirement of `preview` channel across configs, env templates, runtime, gates, and baseline manifests
- **Choice**:
  - Delete `.github/workflows/deploy-web.yml` (keep `deploy-sanity.yml`).
  - `cloudflare.config.ts`: Remove `deploymentChannel` / `PREVIEW_SITE_URL` env lookups and `PREVIEW_SITE_URL` binding; hardcode `DEPLOYMENT_CHANNEL: bindings.text("production")`, set `previewUrls: false` while retaining `workersDev: true`, and list `"!/robots.txt"`, `"!/sitemap.xml"`, `"!/llms.txt"` unconditionally in `assets.runWorkerFirst`.
  - `.env.example` & `.dev.vars.example`: Remove `PREVIEW_SITE_URL` and change `.dev.vars.example` `DEPLOYMENT_CHANNEL=preview` to `DEPLOYMENT_CHANNEL=development` (or remove preview-only channel default).
  - `next.config.js`: Remove `deploymentChannel === "preview"` global `X-Robots-Tag` block (retaining `privateHeaderSources` `X-Robots-Tag: noindex, nofollow` on cart/checkout/builder/search/tracking routes).
  - `utils/deployment-channel.ts` & `utils/server/request-guard.ts`: Narrow `DeploymentChannel` to `"development" | "production" | "test"` and remove `PREVIEW_SITE_URL` origin loading/checks.
  - `scripts/migration/validate-env.mjs`: Remove `PREVIEW_SITE_URL` from URL validation keys.
  - `scripts/migration/check-asset-routing.mjs`: Validate production routing rules unconditionally (including unconditional bypass for `/robots.txt`, `/sitemap.xml`, and `/llms.txt` in `excluded()` / bypass checks) and remove `validateChannel('preview')`.
  - Rename `scripts/migration/check-preview-seo.mjs` → `scripts/migration/check-seo-host.mjs` and npm script `"migration:check-preview-seo"` → `"migration:check-seo-host"`: Verify `public/sitemap.xml`, `public/robots.txt`, and `public/search-index.json` retain `https://inutdesign.com` and contain zero preview hostnames (`workers.dev`, `trycloudflare`, `preview.`), `cloudflare.config.ts` sets `previewUrls: false` and bypasses `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `public/_headers` sets no `X-Robots-Tag`.
  - Re-run `node scripts/migration/inventory-env.mjs` and `node scripts/migration/inventory-call-sites.mjs` to refresh `artifacts/migration/baseline/env-names.json` and `artifacts/migration/baseline/call-sites.json` so `pnpm migration:check-manifests` passes cleanly.
- **Rationale**: Eliminates dead environment variables, dead Worker bindings, and contradictory preview assertions while strengthening static guarantees (`previewUrls: false` + canonical host checks + clean script naming).
- **Alternatives considered**:
  - *Leave `cloudflare.config.ts` and `next.config.js` preview branches dormant*: Rejected per explicit owner decision to clean up the `preview` channel end-to-end and reconcile `cloudflare-static-asset-routing`.

### 5. `inut-cloudflare-local-deploy` skill & documentation alignment
- **Choice**: Update `.agents/skills/inut-cloudflare-local-deploy/SKILL.md`, `.agents/skills/inut-cloudflare-local-deploy/evals/evals.json`, `README.md`, `docs/operations/cloudflare-release.md`, `docs/operations/cloudflare-operations.md`, and `docs/ANALYTICS_GUIDE.md` so:
  - Canonical command sequence is `pnpm release:local && pnpm deploy:vinext` (documented as deploying the prebuilt `.cloudflare/` bundle without `INUT_LOCAL_PREBUILT=1`).
  - Preview requests are explicitly refused as unsupported (local-only production posture; no reference to `.github/workflows/deploy-web.yml` or preview-channel steps), and `evals/evals.json` adds an eval case verifying preview-request refusal.
  - Pre-flight verifies `pnpm 11.5.3`, `pnpm exec cf auth whoami`, `NEXT_PUBLIC_SITE_URL=https://inutdesign.com`, and records `git rev-parse HEAD` + `git status --short`.
  - Post-deploy verifies `artifacts/migration/release/release-manifest.json` (`commitSha`, `dirty`), captures the printed Cloudflare version from `cf` output, and runs the 5 read-only GET `200` smoke checks across apex, `www`, `/search`, `/san-pham/lighters`, and `/creativa` (keeping `workers.dev` strictly as fallback).

## Risks / Trade-offs

- **[Risk] Editing source files after `pnpm release:local` without committing does not change `HEAD` `commitSha`, so `deploy:vinext` `HEAD` check alone won't catch uncommitted post-gate edits; conversely, committing after `release:local` changes `HEAD` and blocks prebuilt deploy** → **Mitigation**: Keep `commitSha === HEAD` to catch stale cross-commit artifacts while `SKILL.md` enforces running `pnpm release:local && pnpm deploy:vinext` back-to-back (and re-running `release:local` or passing `--rebuild` if a new commit was created after the gate).
- **[Risk] Removing `PREVIEW_SITE_URL` and renaming `check-preview-seo.mjs` alters `artifacts/migration/baseline/env-names.json` and `call-sites.json`** → **Mitigation**: Explicitly refresh both baseline files with `inventory-env.mjs` and `inventory-call-sites.mjs` and verify via `pnpm migration:check-manifests`.
- **[Risk] Skill edits break repository AI config validation** → **Mitigation**: Validate `.agents/skills/inut-cloudflare-local-deploy/` (`SKILL.md` YAML frontmatter, local markdown links, symlink absence, and obsolete-path absence via `validateArchitecture` in `.agents/skills/inut-design-workflow/scripts/validate-ai-config.mjs`) and parse `evals/evals.json` cleanly (pre-existing repo-wide `expectedSkills` drift for `migrate-to-vinext`/`workers-*`/`openspec-*` in `validate-ai-config.mjs` on `main` is out of scope for this change).

## Migration Plan

1. Delete `.github/workflows/deploy-web.yml` and remove `preview` channel logic across `cloudflare.config.ts`, `next.config.js`, `.env.example`, `.dev.vars.example`, `utils/*`, and `scripts/migration/*` (including renaming `check-preview-seo.mjs` → `check-seo-host.mjs`).
2. Update `generate-static-manifest.mjs`, `release-manifest.mjs`, `types.ts`, `deploy-vinext.mjs`, `test-current-slugs.mjs`, and `package.json` scripts (`migration:prepare-data`, `migration:check-seo-host`, `build:vinext`, `release:local`, `deploy:vinext`).
3. Refresh `artifacts/migration/baseline/env-names.json` + `call-sites.json` and update `README.md`, operational docs, and `inut-cloudflare-local-deploy` (`SKILL.md` and `evals/evals.json`).
4. Verify locally via unit/fixture scripts, `pnpm exec tsc --noEmit`, `pnpm lint`, scoped `validateArchitecture` skill validation (`inut-cloudflare-local-deploy`) + `evals.json` JSON parse, negative/flag dry-run checks on `deploy:vinext`, and `pnpm release:local` (including prebuilt `--dry-run` without live deploy).
5. **Rollback**: All changes are build/release tooling, Worker config flags (`previewUrls: false`), and docs — reverting the commit restores the previous scripts and config without any data migration or DNS impact.
