---
name: inut-cloudflare-local-deploy
description: "Deploy INUT Design production to Cloudflare Workers from the local machine with the repository's guarded release flow. Use this skill whenever the user asks to deploy, release, publish, ship, promote, or re-deploy the current INUT Design work to Cloudflare/inutdesign.com from local, including shorthand such as 'release local', 'deploy local CF', 'pnpm release:local', or 'đẩy bản production hiện tại lên Cloudflare'."
compatibility: "Requires pnpm 11.5.3, Cloudflare CLI authentication for this repository, the required build-time environment values, and network access."
---

# INUT Cloudflare local production deploy

Use the repository's existing release scripts instead of recreating a deploy
pipeline. The canonical local production command is:

```bash
pnpm release:local && pnpm deploy:vinext
```

This deploys the current worktree to the `inutdesign-web` Cloudflare Worker. It
does not replace DNS, registrar, Worker custom-domain, or account-plan
configuration.

## Before running

1. Read:
   - [release runbook](../../../docs/operations/cloudflare-release.md)
   - [Free-plan policy](../../../docs/operations/cloudflare-free-plan.md)
   - `package.json` scripts
2. Confirm the task is for production. If the user asks for a preview deploy or
   `DEPLOYMENT_CHANNEL=preview` instead, refuse the request explicitly: the
   `preview` deployment channel and `previewUrls` are retired, and web releases
   operate exclusively through this local production workflow. Do not improvise
   a channel switch or run `pnpm deploy:vinext`.
3. Record `git rev-parse HEAD` and `git status --short`. Preserve unrelated
   worktree changes and never commit them as part of a deploy (`release-manifest.json`
   records `dirty: true` without blocking).
4. Verify exact tooling and Cloudflare access:

   ```bash
   pnpm --version
   pnpm exec cf auth whoami
   ```

   Require pnpm `11.5.3` and a working Cloudflare identity. If authentication is
   missing or the OAuth token (~1 hour TTL) expired mid-session, run
   `pnpm exec cf auth logout && pnpm exec cf auth login --no-use-keyring`
   (clearing the stale token prevents `cf auth login` from hanging) only when
   the user has requested local deployment.
5. Set production build context without printing secret values:

   ```bash
   export DEPLOYMENT_CHANNEL=production
   export NEXT_PUBLIC_SITE_URL=https://inutdesign.com
   ```

   Let `.env`/`.env.local` and Worker secrets supply the rest. Never echo, copy,
   or commit secret values.

## Deploy

1. Run the guarded single-pass release and prebuilt deploy chain from the repository root:

   ```bash
   pnpm release:local && pnpm deploy:vinext
   ```

   Do not run `pnpm deploy:vinext` if `pnpm release:local` fails. `release:local`
   exports `DEPLOYMENT_CHANNEL=production` and already runs frozen install,
   lint, type-check, single-pass `build:vinext` (including `migration:prepare-data`
   once without `next build`), safe regressions, secret scan, Worker graph,
   manifests, SEO host guard (`migration:check-seo-host`), writes
   `artifacts/migration/release/release-manifest.json`, and runs
   `pnpm deploy:vinext --dry-run`.

   By default, `pnpm deploy:vinext` deploys the verified prebuilt
   `.cloudflare/` bundle via `cf deploy --prebuilt` after checking that
   `.cloudflare/output/v1/workers/default` and `artifacts/migration/release/release-manifest.json`
   match current `HEAD` (skipping redundant post-build re-runs unless `--verify`
   is passed; `--rebuild` is only for intentionally invoking `vinext-cloudflare deploy`).
   After `pnpm release:local`, restore generated TypeScript caches
   (`git checkout -- tsconfig.tsbuildinfo next-env.d.ts 2>/dev/null || true`)
   and inspect `git diff public/search-index.json` (only build-metadata fields
   `generatedAt`/`sourceCommit` should differ; if indexed content itself changed,
   commit it cleanly before merging).
2. Treat the deploy as an external effect. If the terminal times out or the
   command result is uncertain, inspect the Cloudflare deployment/version state
   before retrying; do not blindly run the deploy a second time.
3. Verify `artifacts/migration/release/release-manifest.json` (`commitSha`,
   `dirty`, `channel`) and capture only sanitized release evidence:
   - source commit and worktree `dirty` flag from `release-manifest.json`;
   - Cloudflare `Current Version ID` printed by `cf`;
   - gate/build pass status;
   - final deploy URL;
   - verification timestamps.

## Verify before reporting success

Run read-only smoke checks against all active production hosts:

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://inutdesign.com/
curl -fsS -o /dev/null -w '%{http_code}\n' https://www.inutdesign.com/
curl -fsS -o /dev/null -w '%{http_code}\n' https://inutdesign.com/search
curl -fsS -o /dev/null -w '%{http_code}\n' https://inutdesign.com/san-pham/lighters
curl -fsS -o /dev/null -w '%{http_code}\n' https://inutdesign.com/skin
curl -fsS -o /dev/null -w '%{http_code} %{redirect_url}\n' https://inutdesign.com/creativa
curl -fsS -o /dev/null -w '%{http_code} %{redirect_url}\n' https://inutdesign.com/creatiave
curl -fsS -o /dev/null -w '%{http_code}\n' https://inutdesign.com/sitemap.xml
curl -fsS https://inutdesign.com/search-index.json | head -n 7
```

All must return `200`, and `sourceCommit` in `https://inutdesign.com/search-index.json`
must match the deployed commit. For changed pages/posts, also verify live HTML
(canonical, `robots`) and mobile `320x700` / `390x844` via `agent-browser`.
Check `https://inutdesign-web.inutdesign.workers.dev/` only as the Worker
fallback, not as the public canonical host.

Do not submit real orders, create real contacts, upload customer data, or send
notifications merely to smoke-test a deploy. Use the completed safe regression
evidence from `release:local` for protected write flows.

## Free-plan and rollback rules

- Production currently uses Workers Free under the owner-approved exception.
  Do not subscribe to Workers Paid or change spend controls automatically.
- Note a Cloudflare quota/CPU/plan warning as a pending Paid-upgrade action.
- Never change DNS, nameservers, registrars, or healthy custom-domain mappings
  after an application deploy.
- If application smoke checks fail, keep DNS/TLS intact, identify the previous
  verified Cloudflare version, and follow the runbook's Worker-only rollback.
  Do not route rollback to Vercel.

## Final response

Report:

- deployed commit and Cloudflare version;
- whether `release:local` and deploy passed;
- HTTP status for apex, `www`, search, lighter, `/skin` (`200`) and legacy `/creativa*` (`301 -> /skin`);
- any warning or pending manual action;
- rollback instruction only when a failure requires it.

Do not claim production success from a successful build or deploy command alone;
the post-deploy smoke checks must pass.
