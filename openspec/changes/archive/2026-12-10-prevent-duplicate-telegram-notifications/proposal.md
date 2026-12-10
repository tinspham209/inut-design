# Proposal

## Why

Duplicate Telegram messages have been observed for lighter orders and quotes. The shared sender retries ambiguous transport failures, so a message already accepted by Telegram can be sent again; production logs do not establish the cause of the pictured incidents.

## What Changes

- Give each new lighter-order and quote notification a durable delivery record and an atomic claim; distinguish confirmed delivery, definite rejection, and unknown outcomes.
- Stop automatic resends after ambiguous outcomes; retain minimal status on the Sanity record and attempt an immediate alert to the SPX Telegram channel when failures are caught.
- Add idempotent quote creation for current clients so retries of the same submission cannot create another record or notification.
- Send quote notifications server-side from persisted quote data, while retaining compatibility for already-open browser sessions during rollout.
- Preserve order and quote submission success independently of notification delivery, and verify existing checkout, analytics, and Telegram consumers.
- Add privacy-safe diagnostics and deterministic concurrency, failure and recovery verification without real customer submissions.

## Capabilities

### New Capabilities

- `commerce-telegram-delivery`: Durable, duplicate-resistant delivery and reconciliation for new lighter order and quote notifications.

### Modified Capabilities

None. Existing lighter-order pricing and idempotent replay guarantees remain in force.

## Impact

Lighter order and quote API handlers, quote frontend and legacy relay, Sanity persistence and schemas, Telegram sender, operator documentation, and focused tests. SPX cron, abandoned checkout and Creativa have distinct existing policies and require regression coverage; their behavior is outside the change. Alerts are best effort and there is no scheduler or automated recovery. This reduces duplicates but cannot promise exactly-once delivery across an ambiguous Telegram response.
