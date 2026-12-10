# OpenSEO evidence and zero-credit policy

Applies to SEO/content research, new articles, existing-article updates, blog
metadata, content audits and product/landing copy, whether invoked directly by a
skill, through OpenSpec, or from a handoff. Do not require OpenSpec for ordinary
content work. Respect the user's requested scope and existing approval rules.

## 1. Free-only gate (mandatory)

- OpenSEO budget is **0 credits and zero additional monetary charges**. Use only
  capabilities explicitly documented as free with no recurring paid effect.
  Unknown cost, even with a positive balance, means do not call.
- Do not use paid SERP, keyword volume/KD/CPC, domain, backlink, competitor,
  AI prompt/visibility, local rank research, paid trackers, new audit starts or
  rendered crawls. No top-ups, trials, purchases, subscriptions or paid schedules.
  A previously cached paid result does not authorize calling a paid endpoint.
- If an authenticated OpenSEO connector is already available, resolve the project
  by domain `inutdesign.com` using `list_projects`. Read `get_project_context`,
  check connected sources, read relevant prior research/report metadata and
  record `whoami` credit balance before data calls. Never expose credentials,
  account identifiers or private analytics in Git, generated public artifacts,
  browser code or customer-facing content. Do not install or configure a
  connector or modify shared settings as a side effect of writing content.
- If balance cannot be verified, the connector is unavailable, a tool indicates
  a charge, or the balance decreases, stop OpenSEO calls (except a free balance
  read to clarify an unexpected charge) and report the limitation/anomaly.
  Continue with supplied evidence, repository, production site/sitemap and
  accessible public sources at no extra charge; do not fabricate metrics.

## 2. Select the right evidence

Check the available tool descriptions before calling; names below are OpenSEO
capabilities, not shell commands or a requirement to install MCP.

| Need | Free capability when connected |
| --- | --- |
| Search demand, CTR, positions, competing URLs | `get_search_console_performance` |
| Organic engagement, landing pages | `get_google_analytics_organic_overview`, `get_google_analytics_organic_landing_pages` |
| Near-ranking opportunity shortlist | `get_search_opportunities` (GSC positions 4–20 joined with GA4) |
| Conversion measurement limitations | `get_google_analytics_key_events`, `get_google_analytics_measurement_health` |
| Existing Google index status (not a live crawl) | `inspect_urls` |
| Prior technical findings | Read existing audits/reports only, e.g. `list_site_audits`, `get_audit_issues`, `get_audit_pages`, `list_reports` |

Use the smallest relevant set of calls. For research/planning or a substantive
SEO update, prefer finalized GSC 28-day and 90-day windows and compare like
periods when useful. Use query/page dimensions for intent and cannibalization.
Filter to the target page/query for a specific edit. Read GA4 landing data for
business relevance when available. For a minor copy correction or an already
evidenced handoff, reuse sufficient evidence; no need to pull unrelated reports.
If GSC/GA4 are not connected, skip those calls.

Record exact date ranges, data coverage and limitations. GSC impressions are
observed visibility, not total search volume; average positions are not live
rankings. Allow for GSC reporting lag and different GSC/GA4 time zones.
Search Opportunities can use engagement rather than conversion data; distinguish
the two. Zero measured purchases do not establish zero real orders. Do not
invent volume, conversion or expected ranking gains.

## 3. Apply evidence to the requested work

- CREATE: inspect current blog slugs and relevant article sections (at least
  two close intents when available), target product/builder and current
  sitemap; choose distinct user intent and useful CTA. Avoid duplicate content,
  not merely duplicate keywords. Do not create filler to meet a count.
- UPDATE: inspect the authorized existing post, its queries/page data when
  relevant, nearby posts, and target route. Identify the exact issue or intent
  gap and preserve slug/canonical, existing facts and unaffected content unless
  explicitly authorized. Do not reopen a bulk audit on a narrow task.
- Product/landing copy: verify claims against actual product data and approved
  policies; distinguish commercial intent from supporting informational blogs.
- Metadata or rendering changes: verify how metadata, canonical and internal
  links are produced; keep code changes scoped and route through the engineering
  skill where appropriate. Data cannot replace factual or browser verification.
- Research/draft-only requests do not authorize implementation, commit, publish,
  deploy or production writes. Explicit direct edit requests authorize only the
  requested scope; no OpenSpec requirement or implied release permission.
- Follow the existing blog contract, scoped validator, artifact regeneration and
  browser checks for actual edits. Separate evidence for a draft from checks
  actually run after implementation.

## 4. Delivery and credit verification

After OpenSEO use, recheck `whoami`. Record the actual balance before/after,
known credit usage, whether any paid calls occurred, sources/date ranges,
evidence reused and remaining gaps in the private delivery summary or supplied
handoff format. If not used, say so; if verification fails, say unverified rather
than claiming zero spend. Do not persist analytics snapshots or private
handoff metrics in public blog Markdown, source or generated artifacts.
