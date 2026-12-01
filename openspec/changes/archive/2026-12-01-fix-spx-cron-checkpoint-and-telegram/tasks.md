# Tasks

## 1. Root-Cause Verification & Environment Checks

- [x] 1.1 Test `createSpxRepository().readCheckpoint` with deterministic mocked/local Sanity responses, including cold-start creation and sanitized 401/403, mutation, and runtime failures; do not read or transmit `.env` or production credentials.
- [x] 1.2 Test `TelegramClient` / `sendWithRetry` with injected fetch responses under Workerd-compatible `redirect: "manual"` and explicit 3xx rejection, and `requestTimeoutMs` (including the `1200ms` cap in `sendFailureAlert`); classify mocked HTTP, timeout, redirect, and network failures without using live credentials.

## 2. Redacted Diagnostics & Checkpoint/Telegram Fixes

- [x] 2.1 Tag errors thrown in `createSpxRepository` (`api-client/spx-sync.ts`) with a safe operation `phase` (`checkpoint_read`, `checkpoint_create`, `checkpoint_save`, `checkpoint_validate`) and HTTP `statusCode` (when present) without exposing tokens, URLs, or response bodies; verify with unit checks in `scripts/test-spx-sync.mjs`.
- [x] 2.2 Update `runAuthorizedSpxSync`, `processOrder`, and `sendFailureAlert` in `pages/api/cron/sync-spx-orders.ts` to emit redacted structured `console.error` diagnostics (phase, HTTP status code, and sanitized error classification only—never secrets, cursor IDs, or order PII) when `readCheckpoint`, `saveCheckpoint`, `processOrder`, orchestration, or Telegram alerting fails, while preserving HTTP 500 `checkpoint_failed` and `telegramAlertErrorCode` precedence; verify with regression tests in `scripts/test-spx-sync.mjs`.
- [x] 2.3 Apply any code fix uncovered in 1.1–1.2 (for example, `spxSync.checkpoint` mutation/validation compatibility or `sendFailureAlert` timeout/retry budget on Workers) and add a deterministic regression case in `scripts/test-spx-sync.mjs` that reproduces and verifies the fix.
- [x] 2.4 Refactor `api-client/sanity-server.ts` and `api-client/keychain-server.ts` to resolve `SANITY_TOKEN`, `NEXT_PUBLIC_SANITY_PROJECT_ID`, and `NEXT_PUBLIC_SANITY_DATASET` lazily per request (preserving exported helper signatures), and verify `/api/orders/lighters`, `/api/sanity/upload-image`, `/api/keychain/uploads`, and `/api/keychain/designs/*` via `pnpm regression:safe` / local `workerd`.
- [x] 2.5 Standardize `TelegramClient` (`utils/telegram/index.ts`) on native `fetch` by default (preserving `fetchImpl` injection for `budget.fetch`) with redacted HTTP status/`error_code` diagnostics, and verify `sync-spx-orders`, `lighter-order.server.ts`, `send-abandoned-checkout-notification.ts`, and `send-quote-notification.ts` behavior in unit tests / local `workerd`.
- [x] 2.6 Replace unsupported `redirect: "error"` in SPX/Telegram Workerd fetches with `redirect: "manual"`, explicitly reject 3xx responses without following them, and add deterministic regression coverage for both services.

## 3. Integration & Release Readiness Verification

- [x] 3.1 Run `rtk pnpm regression:spx`, `rtk pnpm lint`, and `rtk pnpm build` (plus `rtk pnpm regression:safe` if applicable) and confirm all checks pass with zero secret or PII leakage in logs.

## Deferred release gate

Production `SANITY_TOKEN` write permission for `spxSync.checkpoint` in Sanity (`soud11bs`/`production`) and `SPX_SYNC_TELEGRAM_BOT_TOKEN` / `SPX_SYNC_TELEGRAM_CHAT_ID` validity were not checked in this run at the user's direction. This gate remains unresolved and must be satisfied before production deployment. Share sanitized outcomes only; do not share credential values.

## Workflow follow-up

- Deploy the verified fix to production using the guarded Cloudflare local deploy workflow and smoke-test `POST /api/cron/sync-spx-orders` to confirm `checkpoint_failed` and `TELEGRAM_SEND_FAILED` are resolved.
- Archive the OpenSpec change after production verification passes.
