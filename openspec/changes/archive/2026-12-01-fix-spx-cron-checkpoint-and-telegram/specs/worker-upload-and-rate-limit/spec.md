# Spec Delta

## ADDED Requirements

### Requirement: Redacted diagnostics for SPX checkpoint and alert failures
When `POST /api/cron/sync-spx-orders` fails during checkpoint initialization, checkpoint persistence, order orchestration, or Telegram failure alerting, the handler SHALL preserve fail-closed HTTP status precedence and record redacted, non-PII diagnostic metadata (failure phase, HTTP status code, and sanitized error classification) without exposing tokens, cursor values, or customer data.

#### Scenario: Checkpoint creation or persistence fails on cold start
- **WHEN** `POST /api/cron/sync-spx-orders` attempts to read, create, or save the `spxSync.checkpoint` document and Sanity or the Worker runtime rejects or times out the request
- **THEN** the endpoint returns HTTP 500 with `error: "checkpoint_failed"` without advancing or overwriting progress
- **AND** it logs a redacted structured diagnostic entry identifying the checkpoint operation phase, HTTP status code (when available), and sanitized error classification without secrets or cursor contents

#### Scenario: Order processing or orchestration fails unexpectedly
- **WHEN** an unexpected exception occurs while processing an eligible order or coordinating the sync batch
- **THEN** the endpoint preserves its fail-closed error status and summary counts
- **AND** it logs redacted structured diagnostics identifying the phase and sanitized error classification without customer PII or credentials

#### Scenario: Telegram failure alert fails after an SPX or checkpoint error
- **WHEN** the cron failure alert cannot be delivered to Telegram due to an HTTP error, network/redirect error, or exhausted retry budget
- **THEN** the response reports `telegramAlert: "failed"` with a sanitized `telegramAlertErrorCode`
- **AND** the handler logs redacted alert failure metadata (HTTP status or sanitized error classification) without exposing bot tokens, chat IDs, or order details

### Requirement: Per-request secret resolution and Worker-compatible transport for Sanity and Telegram
Server-side Sanity clients and Telegram notification clients used by Worker API routes SHALL resolve secrets per request rather than at module initialization and SHALL use `fetch`-compatible transport in Workers.

#### Scenario: Worker isolate handles order, upload, or notification requests
- **WHEN** a Worker request invokes `/api/orders/lighters`, `/api/sanity/upload-image`, `/api/keychain/uploads`, `/api/keychain/designs/*`, or a `/api/telegram/*` route
- **THEN** the server client reads `SANITY_TOKEN` or Telegram credentials from the active request environment rather than a module-startup snapshot
- **AND** Telegram requests execute over `fetch` without requiring Node-only HTTP adapters
