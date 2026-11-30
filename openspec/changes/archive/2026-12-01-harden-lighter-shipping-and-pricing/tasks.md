# Tasks

## 1. Enforce Secure Production Transport

- [x] 1.1 Enable permanent apex HTTP-to-HTTPS behavior in Cloudflare and document the exact zone setting/change; verify `http://inutdesign.com/checkout/lighters` returns a permanent redirect to the equivalent HTTPS URL.
- [x] 1.2 Add an application/Worker fallback that redirects or rejects plain-HTTP page and API requests before route logic; verify a mocked HTTP `POST /api/orders/lighters` cannot call persistence.
- [x] 1.3 Change the shared browser request guard to compare the full configured origin, including scheme and port, while preserving explicit development and preview origins; verify an HTTP same-host `Origin` is rejected before handler validation.
- [x] 1.4 Add HSTS and canonical-HTTPS response coverage to the release checks; verify an HTTPS checkout response includes the intended transport-security policy.
- [x] 1.5 Extend deployed-path and mocked API checks to `/api/creativa/quote` and `/api/creativa/orders`; verify HTTP requests do not reach `EMPTY_CART` or `INVALID_CAPABILITY` business validation and do not create intents/orders.
- [x] 1.6 Update the API contract inventory for the exact-origin behavior without changing Creativa's existing pricing/order contract; verify the lighter and Creativa commerce fixtures retain their expected no-side-effect behavior.

## 2. Make Lighter Checkout Shipping Fail Closed

- [x] 2.1 Refactor shipping-fee loading into explicit `loading`, `error`, `unresolved`, and `resolved` states without using `0` as a missing-value sentinel; verify focused state tests cover each transition.
- [x] 2.2 Change shipping resolution to require a usable address and exact `da-nang` or `toan-quoc` slug candidates; verify tests cover Quang Tri, positive Da Nang detection, blank/ambiguous input, absent nationwide config, duplicate slugs, and nonnumeric fees.
- [x] 2.3 Remove first-result shipping fallback and disable confirmation while shipping is not resolved; verify an unresolved address or Sanity/CORS failure cannot invoke create-order or design-upload side effects.
- [x] 2.4 Update checkout validation and presentation to require a usable delivery address and explain retry/unresolved states; verify browser/form validation matches server rejection behavior.
- [x] 2.5 Update `docs/SHIPPING_FEE_FEATURE.md` to describe exact-origin loading, explicit failure states, required address behavior, and server authority; verify the documented HTTP, Da Nang, and nationwide cases match the implemented tests.

## 3. Add Server-Authoritative Lighter Pricing

- [x] 3.1 Define an allowlisted lighter-order input contract containing customer/order metadata, product and lighter-type references, quantity, shipping/address input, and non-monetary design fields; verify unknown and oversized values fail focused contract tests.
- [x] 3.2 Treat `_id`, `_type`, order number/date, status, payment status, tracking fields, and all monetary values as server-owned; verify forged values are rejected or omitted from authority with no order write.
- [x] 3.3 Require a nonempty item list, unique `_key` values, unique product/lighter-type pairs, and positive safe-integer quantities; verify duplicate and empty payloads cannot reach persistence.
- [x] 3.4 Add a bounded published-only Sanity server query that resolves product-to-lighter-type relationships, price tiers, and shipping documents; verify missing, draft-only, inactive, and mismatched references produce a client error without persistence.
- [x] 3.5 Extract or reuse safe quantity-tier calculation for server use and compute canonical item unit prices, subtotals, merchandise total, shipping, discount, and final amount; verify tier boundaries, zero/missing price config, duplicate tiers, and integer-overflow cases.
- [x] 3.6 Reject stale or tampered legacy monetary fields and remove authoritative browser money from the normal checkout request; verify unit price, subtotal, shipping, discount, total, and final-amount tampering create no Sanity document.
- [x] 3.7 Build the `ordersLighter` document only from validated server values; verify every persisted item has a unique key, reference integrity, valid subtotal arithmetic, and a consistent full order equation.
- [x] 3.8 Bind the existing idempotency key to one semantic order input; verify an equivalent retry returns the original order while changed customer, address, payment, items, quantity, or non-monetary design input returns a conflict without mutating it.

## 4. Align Downstream Order Consumers

- [x] 4.1 Change purchase analytics to use item prices and final amount from the persisted order response; verify one GA4/Umami/DataLayer purchase per accepted order with values matching the persisted record.
- [x] 4.2 Move newly-created lighter-order notification dispatch into the server persistence path and format the persisted order; verify the browser cannot supply an arbitrary notification snapshot.
- [x] 4.3 Retire or disable `/api/telegram/send-order-notification` as a browser `orderData` relay, remove its browser hook call, and update API contract fixtures; verify a fabricated order payload cannot send Telegram.
- [x] 4.4 Keep order creation non-retryable when Telegram fails, log/alert the notification failure, and document an operator retry path that resolves a persisted order instead of accepting raw browser data; verify the order remains accepted and an order replay does not duplicate the notification.
- [x] 4.5 Ensure order tracking, bank-transfer display, and Telegram use the same authoritative breakdown; verify the Quang Tri example renders 37,000 VND merchandise, 18,000 VND shipping, and 55,000 VND final amount consistently.

## 5. Preserve and Reuse Creativa Safeguards

- [x] 5.1 Add regression coverage for Creativa server quote calculation, reviewed quote digest/totals, and stale-quote rejection; verify lighter changes do not alter Creativa pricing behavior.
- [x] 5.2 Add regression coverage for Creativa semantic fingerprint conflict and equivalent intent replay; verify a reused capability cannot bind to changed checkout input and an equivalent retry returns the same accepted order.
- [x] 5.3 Add regression coverage for Creativa persisted notification receipts and server-read order formatting; verify arbitrary browser order snapshots are not part of its notification flow.
- [x] 5.4 Reuse or reference the Creativa normalization, semantic-conflict, and persisted-notification patterns in lighter implementation notes/tests; verify no unnecessary parallel contract or helper is introduced where an existing shared utility is appropriate.

## 6. Verify the Incident and Release Safely

- [x] 6.1 Add mocked end-to-end lighter order regressions for the observed `LIGHTER-202611301251021` shape, forged `_id`/state fields, duplicate lines, stale money, and idempotency conflict; verify no incorrect or forged order is persisted and no real Sanity order is created.
- [x] 6.2 Add origin/transport regressions for lighter and Creativa POST APIs; verify HTTP same-host origins and direct HTTP production requests cannot reach business logic or persistence.
- [x] 6.3 Run the focused unit/contract tests plus `pnpm lint`; verify all checks pass before a build or deployment is attempted.
- [x] 6.4 Run the project build and mocked Worker/API regression suite; verify route compatibility, rate limits, idempotency, notification contracts, and lighter/Creativa checkout behavior remain intact.
- [x] 6.5 Run browser verification against HTTPS with a mocked shipping failure and with Quang Tri/Da Nang addresses; verify no CORS/configuration failure becomes a zero-fee submit path and capture compact evidence.
- [x] 6.6 Verify production after deployment with read/redirect requests only: HTTP checkout, lighter order API, Creativa quote/order API, and HTTPS HSTS/canonical behavior; verify no unapproved test order is created and record the evidence in change verification notes.
- [x] 6.7 Record any orphan design assets observed during rejected-order testing as a separate operational follow-up; verify the pricing fix does not add unsafe automatic asset deletion or broaden public upload trust.

## Workflow follow-up

- Archive the change only after review and production verification are complete.
- Keep the affected historical order unchanged unless an operator explicitly approves a separate correction.
