# Spec Delta

## MODIFIED Requirements

### Requirement: Local-only production release governance and agent workflow
Production web releases SHALL operate exclusively through the local guarded workflow without GitHub Actions web deploy workflows or a `preview` deployment channel, while preserving Sanity Studio workflows, Free-plan safeguards, read-only post-deploy smoke checks, and Worker-only rollback rules.

#### Scenario: GitHub Actions web deploy and preview channel are retired
- **WHEN** repository workflows, runtime/build configs, env templates, operator docs, and migration gates are inspected
- **THEN** `.github/workflows/deploy-web.yml` does not exist, `.github/workflows/deploy-sanity.yml` remains intact, `cloudflare.config.ts` sets `previewUrls: false` while retaining `workersDev: true`, `.env.example`, `.dev.vars.example`, and `README.md` contain no `DEPLOYMENT_CHANNEL=preview` or `PREVIEW_SITE_URL` instructions, and neither `DEPLOYMENT_CHANNEL=preview` nor `PREVIEW_SITE_URL` is accepted as an active deployment channel

#### Scenario: Agent release workflow enforces pre-flight, prebuilt deploy, and read-only smoke checks
- **WHEN** an operator or agent executes the `inut-cloudflare-local-deploy` skill for a production release
- **THEN** it verifies `pnpm 11.5.3` and `cf auth whoami`, preserves unrelated worktree changes, runs `pnpm release:local` followed by prebuilt `pnpm deploy:vinext`, refuses preview-channel requests, verifies HTTP `200` on `/`, `www`, `/search`, `/san-pham/lighters`, and `/skin`, verifies HTTP `301` from normalized legacy storefront page URLs on the canonical HTTPS origin to their matching Skin destinations, performs smoke checks without production writes, and preserves Cloudflare Free-plan and Worker-only rollback rules
