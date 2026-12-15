# commerce-telegram-delivery Specification

## Purpose

Make new lighter order and quote Telegram notifications duplicate-resistant and provide best-effort alerts when delivery cannot be confirmed.

## Requirements

### Requirement: Persist a notification intent with each new business record
Each new lighter order and quote SHALL have one durable notification intent associated with its persisted authoritative record. A failed intent write SHALL NOT leave a successful creation without an observable intent.

#### Scenario: Newly persisted record
- **WHEN** an order or quote is created successfully
- **THEN** its notification intent is durably discoverable even if the process stops before dispatch

#### Scenario: Equivalent order replay
- **WHEN** an equivalent lighter order request is replayed with its existing idempotency key
- **THEN** no second notification intent or automatic send is created

### Requirement: Claim a notification before dispatch
The system SHALL permit at most one active automatic dispatch for each notification intent, across concurrent requests and Worker instances.

#### Scenario: Competing dispatchers
- **WHEN** two dispatchers try to send the same intent concurrently
- **THEN** only the successful claimant calls Telegram

#### Scenario: Persistence unavailable before claim
- **WHEN** the delivery claim cannot be durably established
- **THEN** Telegram is not called and the intent remains available for reconciliation

### Requirement: Preserve ambiguous delivery outcomes
The system SHALL record confirmed delivery, definite provider rejection, and uncertain delivery separately. It MUST NOT automatically resend after an uncertain outcome or an interrupted in-flight attempt.

#### Scenario: Telegram accepts but response is lost
- **WHEN** the transport times out or disconnects after a send may have reached Telegram
- **THEN** the intent is marked unknown or remains discoverably in flight and no automatic resend occurs

#### Scenario: Success cannot be saved
- **WHEN** Telegram confirms delivery but saving the result fails
- **THEN** the intent remains discoverable as uncertain and no automatic resend occurs

#### Scenario: Confirmed send and replay
- **WHEN** Telegram confirms delivery and the result is saved
- **THEN** the message ID is retained and subsequent dispatch requests do not send it again

### Requirement: Alert on detected notification failures
When a handler detects a failed or uncertain delivery or cannot safely claim or save delivery state, it SHALL attempt a bounded alert to the configured SPX Telegram channel. The alert SHALL identify the affected record without exposing customer details or credentials.

#### Scenario: Delivery outcome is uncertain
- **WHEN** a Telegram send times out and the handler continues running
- **THEN** it attempts an alert with a Sanity record link and does not automatically resend the original notification

#### Scenario: Alert also fails
- **WHEN** the independent channel cannot receive the alert
- **THEN** the failure is logged without secrets or customer details and no recursive alert is attempted

#### Scenario: Worker stops before alert
- **WHEN** the Worker stops before it can send the alert
- **THEN** the durable state remains available in Sanity but no scheduled alert or automatic resend is guaranteed

### Requirement: Quote submission retries are idempotent
An updated client SHALL use a stable key for retries of one quote submission. The server SHALL bind that key to the semantic input and create at most one quote and notification for it.

#### Scenario: Equivalent concurrent retries
- **WHEN** equivalent requests arrive concurrently with the same key
- **THEN** they return the same persisted quote and create at most one notification intent

#### Scenario: Same key with different input
- **WHEN** a key is reused with different quote information
- **THEN** the request is rejected as a conflict without changing the existing quote or sending another notification

#### Scenario: New deliberate submission
- **WHEN** a customer starts a new submission with a new key
- **THEN** it can create a separate quote even if its contents match a previous quote

#### Scenario: Older client without a key
- **WHEN** an older client submits without an idempotency key
- **THEN** its existing submission remains compatible, without a guarantee that separate requests create only one quote

### Requirement: Preserve customer submission and authoritative data
Notification delivery SHALL use the persisted order or quote and SHALL NOT turn a successfully saved customer submission into a failed submission response.

#### Scenario: Telegram is unavailable
- **WHEN** a valid order or quote is saved but its Telegram delivery fails or is uncertain
- **THEN** the customer sees the normal successful submission and an unresolved delivery remains discoverable

### Requirement: Prevent duplicate quote dispatch during rollout
Quote notification dispatch SHALL be owned by the server creation flow and legacy browser notification calls SHALL NOT send another Telegram message.

#### Scenario: Previously loaded browser submits a quote
- **WHEN** an old client creates a quote and then calls the legacy Telegram endpoint
- **THEN** the server sends at most one automatic notification for that quote and the legacy call does not send a second

### Requirement: Preserve unrelated Telegram behavior
SPX alerts, abandoned checkout notifications and INUT Skin notifications SHALL retain their delivery behavior unless separately authorized.

#### Scenario: Other caller uses its existing retry policy
- **WHEN** an unrelated notification or SPX alert runs
- **THEN** the commerce delivery policy does not change its timeout, retry, or budget semantics

#### Scenario: A Skin order notification is generated
- **WHEN** hệ thống tạo thông báo cho đơn storefront qua API thương mại hiện tại
- **THEN** thông báo dùng thương hiệu INUT Skin và link tra cứu `/skin/order-tracking/<id>`
- **AND** link Sanity tiếp tục mở đúng record đã lưu và timeout, retry, idempotency cùng đích gửi giữ đúng hành vi hiện tại.
