# Shipping fee flow

## Scope

The lighter checkout at `/checkout/lighters` loads shipping fees from Sanity,
resolves one deterministic option from a required delivery address, and blocks
submission until the fee is trusted. A loading, CORS/network, missing, duplicate
or malformed configuration is never displayed or submitted as `0 VND`.

Creativa has a separate server-quoted shipping contract under
`utils/creativa/quote.server.ts`; do not replace it with the lighter client flow.

## Source of truth

- Schema: `sanity/schemas/shippingFee.js`
- Model: `models/shippingFee.ts`
- API client: `api-client/shippingFee.ts`
- SWR hook: `hooks/useShippingFees.ts`
- Address detection: `utils/shippingDetection.ts`
- Checkout consumer: `pages/checkout/lighters.tsx`

Each Sanity record contains `name`, `slug`, `fee` and optional `note`. The
current selection contract uses `da-nang` for Đà Nẵng and falls back to
`toan-quoc`; if that record is absent, the first returned fee is the fallback.

## Runtime behavior

1. The checkout loads all `shippingFee` documents through
   `shippingFeeApi.getAll()`.
2. The initial/default fee is `toan-quoc`.
3. A usable delivery address is required. The detector normalizes Vietnamese
   text and selects `da-nang` only after a positive Đà Nẵng match; every other
   usable address requires `toan-quoc`.
4. The checkout has explicit loading, error, unresolved and resolved states.
   Loading/error/configuration gaps disable checkout and do not fall back to
   the first Sanity record.
5. The displayed and submitted breakdown is:

   ```text
   finalAmount = totalAmount + shippingFee - discount
   ```

6. The order stores numeric `shippingFee`, `totalAmount`, `discount` and
   `finalAmount`; the pricing display uses the same recalculated values.
7. Production checkout must run on HTTPS. Sanity does not authorize the
   `http://inutdesign.com` origin, and the browser/order API must reject a
   plain-HTTP request rather than turning the missing fee into zero.
8. The server remains the source of truth for catalog prices and shipping.
   Browser-provided money is validation input only and cannot override Sanity.

## Verification

- Leave the address blank and verify checkout stays unresolved and disabled.
- Use a generic nationwide address and verify the `toan-quoc` record is selected.
- Enter a Đà Nẵng address and verify the automatic selection.
- Simulate a CORS/network error and verify the form shows a retry action while
  create-order and custom-design upload are not called.
- Remove or duplicate the `toan-quoc` record and verify checkout is unavailable.
- Recalculate item totals after quantity changes and verify the submitted
  amount matches the checkout summary.
- In order tracking, verify `shippingFee` and `finalAmount` match the stored
  order.

Do not hardcode current fee amounts in code or documentation; those values are
managed in Sanity.

## Notification failure handling

New lighter orders are persisted with an initial `telegramNotification` state
(`pending`) in the same Sanity creation mutation before Telegram is attempted.
The browser does not submit a Telegram snapshot, and the retired
`/api/telegram/send-order-notification` route returns HTTP 410. Dispatch uses a
revision-guarded claim (`pending -> dispatching`) and a single bounded 10-second
attempt without automatic retries on ambiguous outcomes.

When a delivery, claim, or result-write failure is caught, the handler attempts a
single bounded best-effort alert to the SPX Telegram channel without customer
details or credentials. Operators should inspect the Sanity `ordersLighter`
record (`telegramNotification`) and Telegram history, and follow up with the
customer directly if needed.

The hardened helper script cannot bypass delivery claims and refuses `legacy`,
`sent`, `unknown`, `dispatching`, and `failed` records without calling Telegram:

```text
node scripts/retry-lighter-order-notification.mjs \
  --order=lighter-order-<idempotency-key> --confirm-not-sent
```

Only unattempted `pending` records (for example, if a Worker stopped before
claiming) can be claimed once through that script. See
`docs/operations/cloudflare-operations.md` ("Commerce Telegram Notification Operations")
for full inspection, SPX bot permission verification, and rollback procedures.
