# Proposal

## Why

Production `POST /api/cron/sync-spx-orders` currently fails on every invocation with HTTP 500 `error: "checkpoint_failed"`, `queried: 0`, and `telegramAlertErrorCode: "TELEGRAM_SEND_FAILED"`. Commit `0a56d7c` introduced a mandatory Sanity checkpoint read/create at the start of the cron run (`spxSync.checkpoint`, which does not yet exist in production Sanity), and both `readCheckpoint`/`saveCheckpoint` and `sendFailureAlert` swallow underlying failure details, leaving operators unable to tell whether the failure is caused by Sanity token permissions, payload/schema rejection, Worker runtime/network behavior, or Telegram configuration/budget limits.

## What Changes

- Surface redacted, non-PII diagnostic details (phase, HTTP status code, Sanity/Telegram error code or timeout/network classification) in logs and safe error metadata when `readCheckpoint`, `saveCheckpoint`, `processOrder`, orchestration, or `sendFailureAlert` fails, while keeping secret values and customer data redacted.
- Diagnose and fix the root cause of cold-start `spxSync.checkpoint` creation/persistence failures and `TELEGRAM_SEND_FAILED` on the Cloudflare Workers runtime (including verifying `SANITY_TOKEN` write capability, `api-client/spx-sync.ts` mutation/query behavior, Workerd-compatible redirect rejection with `redirect: "manual"` plus explicit 3xx checks, `AbortSignal.timeout` behavior, and Telegram alert budget/credentials).
- Fix sibling Cloudflare Workers runtime gaps uncovered during investigation:
  - Resolve `SANITY_TOKEN` lazily per request in `api-client/sanity-server.ts` and `api-client/keychain-server.ts` (matching `api-client/creativa-server.ts`) so `bindings.secret()` is never captured as `undefined` at Worker isolate startup.
  - Standardize `TelegramClient` (`utils/telegram/index.ts`) on native `fetch` instead of `axios` so all Telegram routes (`/api/orders/lighters`, `/api/telegram/send-abandoned-checkout-notification`, `/api/telegram/send-quote-notification`, and `/api/cron/sync-spx-orders`) work reliably in `workerd` with redacted error diagnostics.
- Add regression tests in `scripts/test-spx-sync.mjs` for cold-start checkpoint creation failures, checkpoint/orchestration diagnostic classification, and Telegram alert failure diagnostics.

## Capabilities

### New Capabilities

### Modified Capabilities
- `worker-upload-and-rate-limit`: Require SPX cron checkpoint, orchestration, and alert failures to preserve fail-closed HTTP 500 behavior while recording redacted diagnostic error classifications, and require Worker server Sanity clients and Telegram notifications to resolve secrets per request and use `workerd`-compatible `fetch` transport.

## Impact

- `pages/api/cron/sync-spx-orders.ts`: Checkpoint, `processOrder`, orchestration catch blocks, Telegram alert error handling, and redacted structured logging.
- `api-client/spx-sync.ts`: Checkpoint read/create/save request handling and error classification.
- `api-client/sanity-server.ts` & `api-client/keychain-server.ts`: Lazy per-request Sanity client initialization (affecting `/api/orders/lighters`, `/api/sanity/upload-image`, `/api/keychain/uploads`, `/api/keychain/designs/*`).
- `utils/telegram/index.ts`: Native `fetch` default transport and redacted error reporting (affecting `utils/telegram/lighter-order.server.ts`, `pages/api/telegram/send-abandoned-checkout-notification.ts`, `pages/api/telegram/send-quote-notification.ts`, and `pages/api/cron/sync-spx-orders.ts`).
- `scripts/test-spx-sync.mjs`: Deterministic tests for checkpoint cold-start/failure diagnostics and Telegram failure diagnostics.
- Cloudflare Worker production environment: Verification of `SANITY_TOKEN`, `SPX_SYNC_TELEGRAM_BOT_TOKEN`, and `SPX_SYNC_TELEGRAM_CHAT_ID` bindings/permissions.
