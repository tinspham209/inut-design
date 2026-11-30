# lighter-order-pricing-integrity Specification

## Purpose

Ensure lighter orders are priced from trusted catalog and shipping configuration so unavailable browser data or tampered payloads cannot create an incorrect payable order.

## Requirements

### Requirement: Checkout displays only resolved shipping fees
The lighter checkout SHALL display a shipping fee of zero only when a trusted configured shipping choice explicitly resolves to zero, and not when shipping data is loading, missing, or failed.

#### Scenario: Shipping data is still loading
- **WHEN** checkout has no resolved shipping configuration yet
- **THEN** it shows an unresolved or loading state instead of a zero-fee total
- **AND** the order confirmation action is disabled

#### Scenario: Shipping data cannot be loaded
- **WHEN** the shipping-fee request fails because of CORS, network, or upstream availability
- **THEN** checkout shows a retryable error and prevents submission
- **AND** it MUST NOT silently choose `0` or an arbitrary fee record

#### Scenario: No shipping option can be resolved
- **WHEN** loaded configuration lacks the deterministic choice required for the delivery address
- **THEN** checkout identifies shipping as unresolved and prevents submission
- **AND** it does not fall through to the first Sanity result by array order

### Requirement: Nationwide addresses receive the configured nationwide fee
The shipping resolver SHALL require a usable delivery address, SHALL use the configured nationwide option for a valid non-Da-Nang address, and SHALL use the configured zero-fee option only when the address is positively recognized as Da Nang.

#### Scenario: Quang Tri address is submitted
- **WHEN** the normalized delivery address is outside Da Nang and the configured nationwide fee is 18,000 VND
- **THEN** checkout displays 18,000 VND as shipping
- **AND** the authoritative order calculation also persists 18,000 VND

#### Scenario: Da Nang address is submitted
- **WHEN** the normalized delivery address is recognized as Da Nang and the configured Da Nang fee is 0 VND
- **THEN** checkout may display and persist a 0 VND shipping fee
- **AND** the zero value is traceable to the resolved Da Nang option

#### Scenario: Delivery address is missing
- **WHEN** checkout submits without a usable delivery address
- **THEN** shipping remains unresolved and the browser cannot submit the order
- **AND** the order API rejects a request that bypasses the browser as invalid

### Requirement: The order API recalculates trusted monetary values
The lighter order API SHALL resolve referenced products, lighter types, quantity tiers, shipping configuration, and discount policy from trusted server-side data before persistence, and SHALL reject noncanonical client monetary values rather than persisting or silently replacing them.

#### Scenario: Client totals match trusted values
- **WHEN** a valid order references existing catalog items and a server-resolvable shipping choice
- **THEN** the API calculates the canonical monetary values and persists the order
- **AND** persisted values use the same quantity-aware product pricing shown by order consumers

#### Scenario: Client totals are stale or tampered
- **WHEN** submitted item prices, shipping, discount, or totals differ from trusted server calculations
- **THEN** the API rejects the request as a client error with no order persistence
- **AND** the response and persisted document expose no internally inconsistent payable total

#### Scenario: A referenced product or fee is unavailable
- **WHEN** any referenced product, lighter type, pricing tier, or required shipping configuration cannot be resolved
- **THEN** the API returns a non-success response and does not create an order
- **AND** it does not default a missing monetary value to zero

### Requirement: Lighter order input and server-owned fields are strict
The lighter order boundary SHALL require at least one item with unique item keys and unique product/lighter-type pairs, and SHALL derive document identity, type, order date, order status, payment status, and all monetary fields on the server.

#### Scenario: A client submits empty or duplicate items
- **WHEN** an order has no items or repeats an item key or product/lighter-type pair
- **THEN** the API rejects it without persistence
- **AND** it does not create ambiguous Sanity array entries or split one quantity tier across duplicate lines

#### Scenario: A client submits server-owned fields
- **WHEN** a request attempts to control `_id`, `_type`, order number, order date, status, payment status, or server-managed tracking fields
- **THEN** the API excludes those fields from request authority
- **AND** a newly created order uses server-derived identity, pending lifecycle state, and current server time

### Requirement: Order totals remain arithmetically consistent
Every created lighter order SHALL satisfy `finalAmount = sum(orderItems.subtotal) + shippingFee - discount`, and each item subtotal SHALL equal its server-resolved unit price multiplied by quantity.

#### Scenario: A valid order is persisted
- **WHEN** the server creates a lighter order
- **THEN** every item subtotal, the merchandise total, shipping fee, discount, and final amount satisfy the order total equation
- **AND** the returned order is the same authoritative breakdown later read from Sanity

### Requirement: Idempotency replays bind to one order input
An idempotency key SHALL return the originally created order only when the submitted semantic order input is equivalent; a different input under the same key SHALL be rejected.

#### Scenario: The same request is retried
- **WHEN** a client retries an equivalent order request with the same idempotency key
- **THEN** the API returns the original persisted order and does not create another order
- **AND** it does not resend a newly-created order notification

#### Scenario: The same key is reused for a different order
- **WHEN** a client reuses an idempotency key with changed items, customer data, address, shipping, or payment method
- **THEN** the API rejects the conflicting replay without mutating the existing order

### Requirement: Downstream order consumers use the persisted authoritative order
Order tracking, purchase analytics, and Telegram notification SHALL use the authoritative breakdown from successful order persistence, and the browser SHALL NOT be able to supply a complete notification snapshot.

#### Scenario: Notification is sent for the affected address
- **WHEN** the authoritative order has merchandise total 37,000 VND and nationwide shipping 18,000 VND
- **THEN** Sanity, order tracking, analytics, and Telegram use 18,000 VND shipping and 55,000 VND final amount
- **AND** no consumer reconstructs a different amount from client-side state

#### Scenario: A client attempts to submit a forged notification
- **WHEN** a browser calls the order-notification endpoint with fabricated order data or an order identifier that was not newly created by the order service
- **THEN** the notification is not sent from the browser-supplied snapshot
- **AND** any supported notification path resolves the exact persisted order on the server before formatting and sending
