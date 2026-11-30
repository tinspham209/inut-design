# Proposal

## Why

A Facebook in-app browser can open the lighter checkout over plain HTTP. In that origin, Sanity rejects the browser's shipping-fee query with CORS, while the checkout silently treats the missing fee as `0`, and the order API accepts the client-supplied zero fee and totals without server verification. The observed order was therefore persisted and notified as 37,000 VND instead of including the configured 18,000 VND nationwide shipping fee.

## What Changes

- Require canonical HTTPS delivery for the production site and checkout, including Cloudflare edge behavior and an application-level fallback for direct HTTP requests.
- Enforce the exact production origin, including protocol, in browser-request validation instead of treating HTTP and HTTPS requests with the same host as equivalent across lighter and Creativa commerce APIs.
- Make lighter checkout fail closed while shipping configuration is unavailable, unresolved, invalid, or inconsistent with the submitted address.
- Make the order service allowlist the request shape; require a usable address and at least one unique item; and own all identity, lifecycle, payment-status, pricing, and total fields.
- Make the order service resolve product pricing and shipping fees from Sanity, recalculate order totals on the server, and reject malformed, duplicate, stale, or tampered monetary input rather than trusting the browser.
- Detect an idempotency-key replay with different order input and reject it without mutating or replacing the original order.
- Persist and return one authoritative order total used consistently by Sanity Studio, order tracking, analytics, and Telegram notification.
- Remove browser-supplied order snapshots from the order-notification boundary so Telegram can receive only a newly created, server-read persisted order.
- Add focused automated coverage for HTTP origins, CORS/Sanity failure, missing shipping configuration, stale or tampered client totals, and ordinary Da Nang/nationwide checkout behavior.
- Add operational verification for `http://inutdesign.com` redirecting to HTTPS and for the affected order contract.
- Preserve the existing Creativa server-quoted order model; add regression coverage proving HTTP transport is blocked while its pricing, digest, idempotency, and persisted-notification safeguards remain intact.

## Capabilities

### New Capabilities
- `secure-production-transport`: Define canonical HTTPS behavior for production page and API traffic, including direct HTTP entry and secure response headers.
- `lighter-order-pricing-integrity`: Define fail-closed checkout behavior and server-authoritative price, shipping-fee, discount, and total calculation for lighter orders.

### Modified Capabilities

None.

## Impact

- Cloudflare zone/routing configuration and/or Worker request handling, plus shared browser-request origin validation used by lighter and Creativa commerce APIs.
- Lighter checkout shipping state and submit gating in `pages/checkout/lighters.tsx` and `hooks/useShippingFees.ts`.
- Shipping detection and Sanity client/server access around `utils/shippingDetection.ts`, `api-client/shippingFee.ts`, and `api-client/sanity-server.ts`.
- Order API validation and trusted-price calculation in `pages/api/orders/lighters.ts`.
- Lighter order models, idempotency behavior, API contract fixtures, order tracking, analytics, Telegram formatting, and the browser notification hook.
- Creativa quote/order regression coverage as protected prior art for server-authoritative pricing and notification state; its pricing implementation is not intentionally changed.
- The existing public design-upload route remains bounded and rate limited, but upload-to-order cleanup is not guaranteed by this change and is tracked as a residual operational risk if server validation rejects an upload-backed item.
- Checkout/order test coverage and deployment smoke checks; no intentional schema migration is required for existing order documents.
