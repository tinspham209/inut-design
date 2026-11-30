# Verification Notes

## Local and mocked verification

- Focused commerce transport, shipping, order-contract, notification, and Creativa integrity tests: 21 passed.
- `pnpm regression:safe`: passed all 18 API fixtures and integrated pure-check groups.
- `pnpm exec tsc --noEmit`: passed.
- `pnpm lint`: passed with zero errors; repository-wide pre-existing warnings remain.
- `pnpm build:vinext`: passed; 699 prerender HTML/data entries and 615 public asset paths verified.
- Browser verification used a browser-local cart and mocked Sanity data without submitting an order:
  - Quang Tri showed 37,000 VND merchandise, 18,000 VND shipping, and 55,000 VND payable.
  - Da Nang showed 0 VND shipping and 37,000 VND payable.
  - A cold Sanity request failure showed "Không thể xác nhận phí vận chuyển", "Chưa xác định", a disabled submit button, and zero requests to `/api/orders/lighters`.

## Order and notification safety

- The browser no longer sends authoritative monetary fields to the lighter order API.
- The browser notification relay returns HTTP 410; newly created persisted orders are notified server-side.
- Equivalent idempotency retries do not notify; changed semantic input returns a conflict.
- Creativa pricing, reviewed-quote revalidation, fingerprint conflict, and persisted-notification behavior remained intact.

## Upload cleanup observation

No real image upload or real order was created during verification. Rejected-order tests used in-memory mocks, so no orphan Sanity asset was observed. The implementation adds no deletion path and does not broaden the public upload route. If a future rejected order has already uploaded a design asset, cleanup must be handled by a separately authorized operational task after checking references; this change does not automatically delete assets.

## Production verification

Cloudflare `always_use_https` was changed from `off` to `on` at
`2026-11-30T15:43:31.181782Z`. A read-only request to
`http://inutdesign.com/checkout/lighters` returned HTTP 301 with
`Location: https://inutdesign.com/checkout/lighters`.

The guarded production gates passed and deployed Worker `inutdesign-web` version
`d4257d73-69e2-4726-9878-3af88f222e91` on 2026-12-01. The browser-verified
build also added a one-retry Vinext wrapper for the exact host-owned Worker
prerender-entry race, plus release-safe plugin ordering. Read-only production
verification returned HTTP 200 for apex, `www`, the Worker fallback, `/search`,
`/san-pham/lighters`, and `/creativa`. HTTPS checkout included
`Strict-Transport-Security: max-age=31536000; includeSubDomains`.

Direct HTTP requests returned HTTP 301 to the equivalent HTTPS URL for
`/checkout/lighters`, `/api/orders/lighters`, `/api/creativa/quote`, and
`/api/creativa/orders`. HTTPS POST probes with an HTTP origin returned 403 for
all three commerce APIs without valid order input. The retired browser
notification relay returned HTTP 410. No production order or upload was
created.
