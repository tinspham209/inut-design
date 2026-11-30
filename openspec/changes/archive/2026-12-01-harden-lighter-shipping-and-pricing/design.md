# Design

## Context

The lighter checkout currently reads shipping-fee documents directly from Sanity in the browser, stores a selected document ID in form state, and converts a missing selection into a numeric zero. The checkout then sends complete prices and totals to `POST /api/orders/lighters`; the API validates only basic customer and reference fields before persisting those values.

Production currently serves direct HTTP requests with the same application response instead of redirecting to HTTPS. Sanity allows the canonical `https://inutdesign.com` origin but rejects `http://inutdesign.com`, so in-app browsers that enter over HTTP cannot resolve shipping fees. The pricing fix therefore has two independent controls: secure transport and server-authoritative calculation. See the proposal for the incident evidence and scope.

The Creativa skin-laptop checkout was audited as a comparison. It does not reproduce the zero-shipping root cause: its quote is generated server-side from published Sanity records, the submit path recalculates and compares the reviewed quote digest/totals, checkout intents bind an idempotency capability to a semantic fingerprint, and notifications read persisted orders with durable receipt state. Creativa still receives HTTP same-origin POST requests today because the shared origin guard compares hosts rather than complete origins, so the transport hardening applies to it even though its pricing design remains unchanged.

## Goals / Non-Goals

**Goals:**
- Ensure direct production HTTP entry cannot execute checkout or order business logic before canonicalizing to HTTPS.
- Make checkout behavior explicit for loading, unavailable, invalid, and resolved shipping states.
- Treat Sanity catalog and shipping documents as the only sources of order prices at persistence time.
- Keep the persisted order as one authoritative breakdown consumed by tracking, analytics, and notification paths.
- Preserve the `inut-lighters-cart` localStorage contract and quantity-tier UX while removing its monetary authority at the API boundary.
- Reuse proven Creativa server-pricing, semantic-conflict, and persisted-notification patterns where they fit the existing lighter order model.

**Non-Goals:**
- Migrating or retroactively repricing historical orders.
- Replacing or broadly refactoring Creativa's separate server-quoted order contract; this change only adds shared transport protection and regression coverage.
- Adding a new payment, coupon, discount, or shipping carrier system.
- Trusting an unverified HTTP origin by adding it to Sanity CORS.
- Moving all public Sanity reads behind server routes as part of this change.

## Decisions

### 1. Canonicalize at the edge, with an application fallback

Configure Cloudflare production to redirect apex HTTP requests to the identical HTTPS URL with a permanent status. Add a Worker/application request guard as defense in depth so an incorrectly configured edge cannot run pages or APIs over HTTP.

The fallback returns the redirect before route-specific logic. POST requests are redirected rather than processed; the business endpoint will not create an order on the HTTP request. HTTPS-only deployment is a release gate, not an implementation assumption.

`validateBrowserJsonRequest` also compares the complete request origin, including scheme and port, with the configured production, preview, or development origins. A matching hostname over HTTP no longer bypasses the production HTTPS-origin allowlist.

**Alternatives considered:**
- Add `http://inutdesign.com` to Sanity CORS. Rejected because it preserves unencrypted customer checkout traffic and masks the transport misconfiguration.
- Rely only on application redirects. Rejected because Cloudflare's edge is the earliest and most reliable canonicalization point, including assets and in-app browser entry.
- Rely only on Cloudflare settings. Rejected because the current incident demonstrates that configuration drift must have a testable application fallback and smoke check.
- Continue comparing only `Origin.host` to `Host`. Rejected because it makes `http` and `https` equivalent at the API guard.

### 2. Model shipping as an explicit state machine on the client

Represent shipping as at least `loading`, `error`, `unresolved`, and `resolved`. The current `selectedFee?.fee || 0` behavior is removed. A zero fee is rendered or submitted only from a `resolved` option whose configured numeric fee is zero.

The checkout disables submission outside `resolved`, exposes a retryable message for load failures, and performs deterministic selection by Sanity `slug`. It never chooses the first result as a fallback. A usable delivery address is required. The `da-nang` rule must be positive and intentional; every other usable address resolves to `toan-quoc`. Address classification is deliberately conservative at the monetary boundary: an absent address blocks submission rather than becoming free or nationwide implicitly.

**Alternatives considered:**
- Keep `0` as a temporary display value while loading. Rejected because it reproduces the incident and can mislead the user immediately before submission.
- Select by result order. Rejected because GROQ result order is not a business rule and can select an incorrect fee when configuration changes.

### 3. Recalculate the order on the server

The client submits allowlisted customer/order metadata, product and lighter-type references, quantity, the selected shipping option identifier/slug, and any non-monetary design data. The server does not treat client prices or totals as authoritative and rejects unknown or server-owned fields rather than spreading the request into Sanity.

The server:

1. Validates an allowlisted payload shape, a usable address, at least one item, positive safe-integer quantities, unique item keys, unique product/lighter-type pairs, references, and shipping option.
2. Fetches current published product/lighter-type data and price tiers from Sanity with the server client.
3. Verifies that a product's resolved lighter type matches the submitted lighter type.
4. Applies the existing highest-applicable-quantity-tier rule to calculate unit price and subtotal.
5. Resolves shipping by slug/configuration and verifies that Da Nang versus nationwide classification agrees with the submitted address.
6. Applies the current server discount policy, presently zero.
7. Builds the complete `ordersLighter` document from authoritative monetary fields only after all arithmetic is safe and internally consistent.

Identity (`_id`, `_type`, order number), order date, initial status, payment status, tracking fields, and all monetary fields are server owned. When legacy client monetary or server-owned fields are present, the request is rejected with a 4xx response and no persistence. A future discount must be represented by a server-owned policy or validated server reference; it must not become an arbitrary client number.

Before creating a document, the server reads the idempotency-key-derived order ID. If it exists, the server compares the submitted semantic inputs—customer fields, address, payment method, item references and quantities, and non-monetary design data—with that persisted order. An equivalent retry returns the original order. A different payload returns a conflict and cannot replace or mutate the existing order. This avoids a second request with the same key becoming an unreviewed change.

The implementation should follow the established Creativa boundary rather than introduce an unrelated validation style: normalize input before hashing/comparison, keep the mutation result separate from the public response, and use server-read records for any post-persistence side effect. A full Creativa intent-document migration is not required for lighter orders unless implementation testing shows the existing `createIfNotExists` record cannot enforce equivalent replay semantics safely.

**Alternatives considered:**
- Overwrite mismatched client prices silently. Rejected for the first implementation because accepting a contradictory checkout payload can conceal stale UI state and make incident diagnosis harder.
- Continue sending all prices and only validate the equation. Rejected because a tampered payload can be internally consistent while underpricing the catalog.
- Cache trusted pricing separately. Rejected for this change because Sanity remains the established source of truth; premature caching would add invalidation and stale-price risk.

### 4. Persist first, then notify from the persisted result

After `createLighterOrder` succeeds, every downstream side effect consumes the returned persisted order. This removes reliance on pre-submit cart values for purchase analytics and Telegram.

The browser no longer posts a complete `orderData` snapshot to `/api/telegram/send-order-notification`. The create-order server path invokes the notification dispatcher only when the mutation actually created a document, and the dispatcher formats the exact persisted order read by the server. The old browser notification route is retired or changed so it cannot accept arbitrary order snapshots. A Telegram failure is logged/alerted and does not roll back the already persisted order; it MUST NOT be retried as an HTTP order creation replay.

The persisted order continues to use the existing `ordersLighter` schema fields. The server rejects unknown fields rather than spreading arbitrary request data into the document. Purchase analytics still runs once client-side after the successful response, using the persisted response's item prices and final amount rather than the cart's pre-submit values.

### 5. Verify both failure and normal paths

Automated tests cover:

- direct HTTP redirect behavior for a page and the lighter order API;
- direct HTTP behavior for Creativa quote/order APIs, including proof that business validation did not run;
- checkout loading, Sanity/CORS failure, missing `toan-quoc`, and unresolved selection;
- Da Nang zero fee and nationwide configured fee;
- stale and tampered unit prices, subtotals, shipping, discounts, and final amounts;
- client attempts to control identity, status, order time, payment status, or tracking fields;
- empty, duplicate, missing, or mismatched catalog references;
- same idempotency key with equivalent and conflicting semantic input;
- forged or browser-supplied Telegram order snapshots;
- tiered quantity pricing and arithmetic invariants;
- one persisted authoritative breakdown shared by response, tracking, analytics, and Telegram formatting.
- regression coverage showing Creativa still recalculates quotes, rejects changed reviewed totals, binds capabilities to one semantic request, and dispatches from persisted notification state.

Production smoke evidence must not submit a real order. An API contract test uses the existing mocked persistence/testing pattern.

## Risks / Trade-offs

- [Sanity is temporarily unavailable] -> Checkout remains unavailable and the order API returns a non-success response rather than creating an underpriced order.
- [A valid catalog change occurs between client display and submit] -> The server calculates the current trusted price; the client mismatch check surfaces a retry needed instead of silently charging a stale value.
- [Redirecting POST might be replayed by a client with the wrong method] -> Production uses a permanent redirect policy, and the application/API must only accept the HTTPS request; tests verify no HTTP persistence.
- [Adding server reads increases order latency] -> Reuse a bounded Sanity query for all item references and one shipping configuration query, and preserve idempotent create behavior.
- [Facebook in-app browser or proxy strips redirect behavior] -> The application fallback plus deployment tests make canonical HTTPS independently enforceable.
- [Historical zero-fee orders cannot be proven as Da Nang or configuration failures] -> Do not mutate them automatically; classify and correct only through explicit operational review.
- [A customer can assert a different address or city] -> Server-side address matching cannot prove physical geography. Apply conservative classification and retain manual fulfillment review; do not claim that a textual address is anti-fraud proof.
- [An invalid upload-backed order can leave an orphan Sanity asset] -> Keep the current upload size/rate limits and do not delete referenced or untrusted assets automatically. Track orphan cleanup as a separate operational follow-up rather than expanding this pricing change into asset-ticket ownership.
- [Server-side Telegram delivery fails after persistence] -> Keep the order non-retryable, surface the notification failure in logs/alerts, and provide an operator retry path that reads the persisted order instead of accepting browser data.

## Migration Plan

1. Add server-side trusted pricing and shipping resolution behind the existing idempotent lighter-order endpoint while retaining accepted customer/reference fields.
2. Add explicit checkout shipping states, require a usable address, and disable submission until the configuration is resolved.
3. Add request allowlisting, server ownership, duplicate/reference validation, trusted pricing, and idempotency conflict detection.
4. Change the browser order request to omit authoritative monetary fields; reject any remaining legacy monetary or server-owned fields on the server.
5. Move order notification dispatch into the server persistence path and switch analytics to the persisted response.
6. Enable Cloudflare Always Use HTTPS and HSTS, then deploy the application fallback and verify direct HTTP behavior in preview before production.
7. Release gates run the focused contract/unit tests, lint, build, and mocked API smoke checks. Production smoke checks only read/redirect behavior and must not create an order.

Rollback consists of reverting the application bundle and/or Cloudflare HTTPS rule only if the secure transport change itself causes an availability regression. Do not restore client-authoritative pricing because that reopens the underpricing path; if a server pricing defect occurs, temporarily disable lighter order submission with an explicit user message until corrected.
