# Tasks

## 1. Durable state and transport policy

- [x] 1.1 Add minimal schema-compatible notification state (`state`, `nonce`, `messageId`, `outcome`, hiding technical `nonce` and `idempotencyFingerprint` in Studio UI) initialized atomically with new lighter orders and quotes; verify create, failure, legacy documents and order replay using isolated Sanity fixtures.
- [x] 1.2 Implement simplified revision-guarded claim and nonce-fenced result updates without redundant persisted counters or timestamps; test concurrent claim, conflicting patches, Worker termination and failed outcome persistence.
- [x] 1.3 Add the commerce-only single-attempt Telegram policy with bounded 10-second timeout and minimal `{ state, outcome, messageId? }` outcome classification; test accepted-then-timeout, 5xx, invalid response, confirmed success and clear rejection with a simulated transport.

## 2. Order and quote integration

- [x] 2.1 Dispatch lighter notifications from persisted orders through the durable claim and preserve creation response and replay behavior; run lighter order and notification regressions with fixtures.
- [x] 2.2 Move quote notification into the server creation flow, using persisted data and preserving response, form UX and analytics; verify success and failure with isolated API/browser mocks.
- [x] 2.3 Replace the legacy quote relay with a compatible non-sending response and remove the new frontend call; test old-client create-then-relay and assert one automatic provider call.
- [x] 2.4 Add stable per-submission quote idempotency and atomic semantic replay checks; test concurrent retries, changed-input conflicts, intentional new submissions and old clients without keys.
- [x] 2.5 Update local API contracts and saved repeatable requests for changed quote and relay behavior; verify status codes, validation, rate limiting, compatibility and exclusion of internal state and keys from public responses without live writes.

## 3. Failure alerts and operations

- [x] 3.1 Implement a single bounded best-effort alert to the SPX Telegram channel on caught delivery, claim or result-write failures using minimal safe fields; test accepted-then-timeout, unavailable channel, privacy, and no recursive alerts with mocks.
- [x] 3.2 Disable or harden the existing lighter retry script so it cannot bypass delivery claims; test behavior for legacy, unknown and already-sent records without production data.
- [x] 3.3 Document Sanity record inspection (minimal state and hidden technical fields), direct customer follow-up, best-effort alert limitations, SPX bot permission verification, transition and rollback risks; verify references and procedures against fixtures.

## 4. Integration verification

- [x] 4.1 Run focused concurrency, quote, order, notification and SPX regressions, and verify abandoned checkout and Creativa caller policies remain unchanged.
- [x] 4.2 Run `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build:vinext`, applicable `pnpm regression:safe` and `pnpm test:unit`; record results and any environment limitations.
- [x] 4.3 Verify quote and checkout UX with browser mocks, including a prior-client relay call and dual analytics without real orders or Telegram messages; record evidence and remaining production validation.
