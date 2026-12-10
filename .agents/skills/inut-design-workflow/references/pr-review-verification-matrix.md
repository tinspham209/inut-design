# PR verification matrix

Load from trusted base. Match by semantic impact and affected consumers; paths below are examples, not a complete authorization list. Union checks, deduplicate, escalate unknown scope. Scripts are from package.json unless an existing skill explicitly documents a standalone command. Confirm definitions at base and inspect execution graph at head. No CI, release:local, deploy or real orders.

| Scope / risk | Minimum relevant verification | Expand / hold |
| --- | --- | --- |
| R0 README, Markdown, PR template | Static scope, links, template sections | If runtime instructions or controls change, R4 |
| R4 .agents/skills, AGENTS.md, OpenSpec | bash scripts/validate-ai-config.sh for skill/AI docs; inspect OpenSpec instructions with installed CLI if config touched | Owner review; never trust proposed policy; missing CLI is not pass |
| R1 blog/*.md | Scoped validator per [blog contract](../../inut-content-writer/references/blog-contract.md), pnpm migration:blog-data, pnpm migration:search-index; factual/CTA/canonical and duplicate intent | Browser skill for rendered change; SEO generation for slug/index changes |
| R1 product/service copy, FAQ, public metadata | Source facts, links, intent; pnpm migration:search-index for indexed changes | TSX: lint/typecheck; shared UI or routing escalates R2; unverified prices/policy hold |
| R2 route/redirect/header/canonical | pnpm migration:verify-routes, pnpm migration:seo; lint/typecheck and pnpm build:vinext for runtime/routing per engineering skill | New route can conflict with fixed 74-route baseline; owner-approved contract update, no automatic baseline weakening |
| R2 UI/shared layout | pnpm lint, pnpm exec tsc --noEmit, targeted browser via browser skill (320x700, 390x844, desktop as relevant) | Build for runtime; check impacted routes, console, overflow, images, links, H1/canonical; screenshot same state/viewports |
| R3 cart/pricing/order/API | pnpm test:unit, pnpm regression:safe, pnpm migration:verify-apis if API contract touched, lint/typecheck | Use mocks; verify checkout contract; no production writes; owner authorization |
| R3 SPX/notification | pnpm regression:spx or pnpm regression:creativa-notification as applicable, pnpm regression:safe | Idempotency, duplicate delivery, unknown outcomes and redaction; no real notifications |
| R3 analytics/Sanity | lint/typecheck, focused regression, contract/fixture inspection | GA4 + Umami once per action; no private data; no production mutation |
| R4 Worker/runtime/dependencies/secrets | lint/typecheck, pnpm build:vinext where relevant, pnpm migration:check-worker-graph, pnpm migration:check-secrets (use build-required flags when checking built output), pnpm migration:check-manifests as appropriate | Owner review, safe install audit; never run deployment |
| Generated artifacts / unknown | Compare source and semantic output; enumerate coverage and dependencies | Unmapped or inaccessible material changes hold auto-merge |

## Semantic route impact

An existing public page path is a signal to inspect route impact, not proof of a route/runtime change. The advisory planner emits a semantic-route-impact-review flag for page/config/SEO-policy paths; the reviewer must inspect the actual diff and consumers. Supply routeContractChanged for changed routes/redirects/headers, indexingChanged for changed indexing policy, and runtimeChanged for runtime changes. Route contracts require route, SEO and Vinext build checks; indexing-only changes require SEO checks; runtime changes require the applicable build. Copy-only changes still need relevant content, lint/type-check and targeted rendering checks, not an unrelated full build. Do not infer absence of impact from omitted flags or treat the planner as the authoritative gate.

## Artifact traps

- migration:seo generates public/sitemap.xml and public/robots.txt before verifying. These are currently ignored; distinguish source policy from generated runtime output, preserve any committed candidate before regenerating and inspect resulting routes.
- migration:verify-routes compares fixed baseline of 74 page modules, headers and redirects, not live HTTP behavior. It imports next.config.js. A legitimate new route may need separately authorized baseline/verifier changes; never change baseline just for green.
- migration:search-index reads dynamic Sanity sources and loads local env files. No production credentials in reviewer checkout; use approved public read-only or fixed fixture input when available, otherwise mark blocked. Compare documentsHash and relevant documents/facets with equivalent source data; generatedAt/sourceCommit vary. Do not attribute unrelated CMS drift to PR.
- migration:blog-data compiles source Markdown and runs sanitizer self-check. Check changed posts and generated entries; a successful compile does not prove browser rendering.
- regression:safe uses mock/pure tests and writes a local report; inspect current fixtures and safe modes first. It is not evidence of actual browser checkout or real external delivery.
- Review unexpected build artifacts (e.g. tsconfig.tsbuildinfo) and unrelated files; no patch is not complete coverage.
- Existing lint/type/build requirements apply when relevant; docs-only PRs need no application build. Record exact command and actual outcome, including missing prerequisites.
