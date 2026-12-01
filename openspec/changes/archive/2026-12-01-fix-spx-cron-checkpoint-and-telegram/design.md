# Design

## Context

See `proposal.md` for motivation. Investigation of the production failure (`error: "checkpoint_failed"`, `queried: 0`, `telegramAlertErrorCode: "TELEGRAM_SEND_FAILED"`) established:

- Total elapsed time in production was ~250 ms (`23:44:49.961Z` → `23:44:50.211Z`), showing both `readCheckpoint` and `sendFailureAlert` failed immediately rather than timing out.
- The deployed Cloudflare Worker (`inutdesign-web`) has `SANITY_TOKEN`, `SPX_SYNC_SECRET`, `SPX_SYNC_TELEGRAM_BOT_TOKEN`, `SPX_SYNC_TELEGRAM_CHAT_ID`, `NEXT_PUBLIC_SANITY_PROJECT_ID=soud11bs`, and `NEXT_PUBLIC_SANITY_DATASET=production` bound.
- A read-only query to Sanity (`*[_id == "spxSync.checkpoint"][0]`) succeeded (HTTP 200) and returned `null`, confirming the checkpoint document does not exist yet in production.
- Consequently, every invocation enters the cold-start `mutate([{ create: { _id: "spxSync.checkpoint", ... } }])` branch inside `createSpxRepository().readCheckpoint` (`api-client/spx-sync.ts`).
- `pages/api/cron/sync-spx-orders.ts` wraps `readCheckpoint`, `saveCheckpoint`, `processOrder`, and the outer orchestration loop in bare `catch {}` blocks that discard the exception, status code, and phase.
- `sendFailureAlert` in `pages/api/cron/sync-spx-orders.ts` passes `suppressErrorLogs: true` and `requestTimeoutMs: Math.max(250, Math.min(1200, remainingMs - 250))`, collapsing any non-budget error to `TELEGRAM_SEND_FAILED`.
- A real local `vite preview` / Workerd invocation showed that Workerd rejects `redirect: "error"` before making outbound requests (`Invalid redirect value`), causing both Sanity checkpoint reads and Telegram alerts to be classified as network failures.
- Sibling server adapters `api-client/sanity-server.ts` and `api-client/keychain-server.ts` instantiate `@sanity/client` at module top-level using `process.env.SANITY_TOKEN`, whereas Cloudflare Worker `bindings.secret()` values are populated per request.
- Sibling Telegram callers (`utils/telegram/lighter-order.server.ts`, `pages/api/telegram/send-abandoned-checkout-notification.ts`, `pages/api/telegram/send-quote-notification.ts`) instantiate `TelegramClient` without `fetchImpl`, falling back to `axios.post(...)`.

## Goals / Non-Goals

**Goals:**
- Resolve the code-level causes of the Sanity checkpoint cold-start failure and Telegram send failure using deterministic local tests for Sanity mutation/query behavior, Workerd-compatible manual redirect rejection, `AbortSignal.timeout`, and Telegram alert budgets.
- Keep production Sanity write permission and Telegram credential validation as operator-owned release gates; this run must not read or transmit credential values, and only sanitized outcomes may be shared.
- Add redacted, structured diagnostic logging for checkpoint (`read` / `create` / `save`), `processOrder`, orchestration, and Telegram alert failures without leaking secrets, cursors, or customer PII.
- Ensure all server Sanity clients and `TelegramClient` resolve secrets per request and use `workerd`-compatible `fetch` transport.
- Keep the 45-subrequest budget, reject redirects without following them, and preserve fail-closed HTTP 500 behavior.

**Non-Goals:**
- Changing the Sanity dataset, removing the checkpoint mechanism, or altering the 45-subrequest ceiling.
- Adding new Cloudflare bindings (KV/D1/Durable Objects) or native Cron Triggers.
- Logging request headers, tokens, cursor IDs, or order payloads.

## Decisions

1. **Tag checkpoint errors with operation phase and HTTP status in `api-client/spx-sync.ts`.**
   - *Rationale:* `createSpxRepository` performs three distinct operations (`checkpoint_read`, `checkpoint_create`, `checkpoint_save`) plus `validateSpxCheckpoint`. Attaching a sanitized `phase` and `statusCode` (from `response.status` or error `name`/`message` allowlist) lets `runAuthorizedSpxSync` log actionable diagnostics without exposing Sanity response bodies or tokens.
   - *Alternatives considered:* Returning raw Sanity error bodies in the HTTP response — rejected to avoid leaking internal schema/project details to callers.

2. **Emit redacted structured logs in `pages/api/cron/sync-spx-orders.ts` for checkpoint and Telegram failures.**
   - *Rationale:* Cloudflare Workers Observability (with `invocationLogs: true`, `headSamplingRate: 0.1` in `cloudflare.config.ts`) captures `console.error` JSON lines. Logging `{ route: "/api/cron/sync-spx-orders", phase, statusCode, errorClass }` gives immediate root-cause visibility in Workers logs while adhering to `docs/operations/cloudflare-operations.md` redaction rules.
   - *Alternatives considered:* Removing `suppressErrorLogs` in `TelegramClient` — rejected if `TelegramClient` logs raw URLs containing the bot token; instead, log only sanitized status/error class in `sendFailureAlert`.

3. **Resolve `SANITY_TOKEN` lazily per request in `api-client/sanity-server.ts` and `api-client/keychain-server.ts`.**
   - *Rationale:* Creating `@sanity/client` at module top-level captures `process.env.SANITY_TOKEN` before Worker request `env` bindings are active. Moving to a lazy per-request getter (matching `api-client/creativa-server.ts`) preserves existing exported function signatures and avoids `undefined` tokens in `workerd`.
   - *Alternatives considered:* Rewriting all callers to pass `env` explicitly — rejected as unnecessary churn given `vinext` populates `process.env` per request.

4. **Use native `fetch` as the default transport in `TelegramClient` (`utils/telegram/index.ts`).**
   - *Rationale:* Removing the `axios` dependency from `TelegramClient.sendMessage` (defaulting `this.fetchImpl = fetchImpl ?? fetch`) unifies SPX cron and all other Telegram routes on `workerd`-native `fetch`, removes Node adapter risk, and lets `sendMessage` extract Telegram's `error_code`/HTTP status safely without logging bot-token URLs.
   - *Alternatives considered:* Keeping `axios` for non-cron routes — rejected because `axios` adds bundle/adapter fragility in `workerd`.

5. **Verify local Workers compatibility; gate release on operator-supplied production evidence.**
   - *Rationale:* Workerd rejects `redirect: "error"`, so cron transports use `redirect: "manual"` and explicitly reject 3xx responses without following them. `createSpxRepository` uses `AbortSignal.timeout`. Local Workerd requests and deterministic mocks verify code/runtime behavior. Production Sanity write permission and Telegram credential validity remain operator release gates; only sanitized results should be shared.

## Risks / Trade-offs

- [Logging reveals too much] → Restrict logged fields to a strict allowlist (`phase`, `statusCode`, `errorCode`, `errorName`) and never log URLs, tokens, headers, or Sanity document contents.
- [Sanity token lacks write permission in Worker] → Cannot be fixed in code alone; tasks include an explicit environment/token verification step.
- [Telegram 1200ms timeout is tight from edge] → Inspect `sendFailureAlert` timeout/retry behavior during implementation if diagnostics show `AbortError` / timeout.

## Migration Plan

1. Implement redacted diagnostics and any runtime/transport fixes identified during local `workerd` + Sanity/Telegram verification.
2. Run `pnpm regression:spx`, `pnpm lint`, and `pnpm build` (and `pnpm regression:safe` if available).
3. Before releasing via the guarded local deploy workflow, obtain operator-confirmed production `SANITY_TOKEN` write access and `SPX_SYNC_TELEGRAM_*` validity; share sanitized outcomes only.
