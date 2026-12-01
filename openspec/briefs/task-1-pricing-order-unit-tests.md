# Spec Brief — Task 1: Unit Tests for Pricing & Order Logic

> **Status**: Draft brief for `/opsx:propose`
> **Target Change Name**: `add-pricing-order-unit-tests`
> **Related Specs**: [`openspec/specs/lighter-order-pricing-integrity/spec.md`](../specs/lighter-order-pricing-integrity/spec.md)

## 1. Context & Problem

Pricing and order calculation are the most critical business invariants in the codebase, yet `utils/priceCalculator.ts` currently has **zero** unit tests, and `utils/shippingDetection.ts` / `utils/lighterOrder.ts` only have partial contract coverage. Existing `node:test` suites in `scripts/tests/*.test.mjs` run via `scripts/register-typescript-loader.mjs` without needing any new test framework.

## 2. Decisions Locked In

- **Runner**: Built-in `node:test` + `node:assert/strict` with `./scripts/register-typescript-loader.mjs` (no Jest/Vitest).
- **Script**: Add `"test:unit"` in `package.json` for **local execution only** (do **not** wire into CI or `release:local` gate in this change).
- **Scope**:
  - **New suite**: `utils/priceCalculator.ts` (currently 0 tests).
  - **Expand/complete coverage**: `utils/shippingDetection.ts` (`scripts/tests/lighter-shipping.test.mjs`) and `utils/lighterOrder.ts` (`scripts/tests/lighter-order-contract.test.mjs`).
  - **Out of scope**: `utils/spx/*` is already thoroughly covered by `scripts/test-spx-sync.mjs` (`pnpm regression:spx`, 1788 lines) — do not duplicate it.

## 3. Codebase Grounding & Loader Constraints

- **Loader (`scripts/typescript-loader.mjs`)**:
  - Resolves `@/*` -> `./*`, relative `./` and `../`, and extensions `[exact, .ts, .tsx, .js, index.ts]`.
  - **Caveat**: Does **not** read `tsconfig.json` (`@/api` and `@/api/*` are not mapped; `@/utils/*` and `@/models/*` work).
  - **Caveat**: `ts.transpileModule` strips types without type-checking; `pnpm exec tsc --noEmit` must still pass.
  - **Convention**: Existing tests in `scripts/tests/lighter-shipping.test.mjs` and `scripts/tests/lighter-order-contract.test.mjs` register `./scripts/typescript-loader.mjs` at top-level and dynamically `await import(...)` `.ts` modules so they work both via `node --test` and `node --import ./scripts/register-typescript-loader.mjs --test`.

## 4. Requirements & Test Cases

### R1. `scripts/tests/price-calculator.test.mjs` (New)

Cover every export of `utils/priceCalculator.ts`:

1. **`calculateUnitPrice(priceTiers, quantity)`**:
   - Empty / nullish `priceTiers` -> returns `0`.
   - `quantity <= 0` (`0`, `-1`, `-100`) -> returns `0`.
   - Unsorted `priceTiers` input -> picks highest tier where `quantity >= tier.quantity` (does not assume pre-sorted input).
   - Exact tier boundary (`quantity === tier.quantity`) and between-tier quantities.
   - `quantity` below minimum tier -> falls back to lowest tier's `price` (or `0` if missing).
   - `NaN` quantity edge case (document/assert current behavior or guard if fixed).
2. **`calculateItemTotal(unitPrice, quantity)`**:
   - Standard multiplication (`unitPrice * quantity`).
   - Negative `unitPrice` or negative `quantity` -> returns `0`.
   - Zero `unitPrice` or zero `quantity` -> returns `0`.
3. **`calculateCartTotal(items)` & `calculateCartItemCount(items)`**:
   - Empty array -> `0`.
   - Multiple items -> exact sum of `subtotal` / `quantity`.
4. **`calculatePriceBreakdown(totalAmount, shippingFee, discount)`**:
   - Defaults (`shippingFee = 0`, `discount = 0`).
   - Standard `totalAmount + shippingFee - discount`.
   - Clamping: when `discount > totalAmount + shippingFee`, `finalAmount === 0` (never negative).
5. **`formatPrice(price)` & `formatPriceTier(tier)`**:
   - `formatPrice(0)` -> `"0₫"`, `formatPrice(35000)` -> `"35.000₫"` (vi-VN formatting, no decimals).
   - `formatPriceTier({ quantity: 1, price: 35000 })` -> `"1pc - 35.000₫"`; `quantity > 1` -> `"${n}pcs - ..."`.
6. **`getPriceTierOptions(priceTiers)`**:
   - Returns formatted `{ value, label, unitPrice }` sorted ascending by `quantity`.
   - Verify/guard against unintended in-place mutation of the caller's `priceTiers` array (note: L127 currently calls `priceTiers.sort(...)` in place).

### R2. `scripts/tests/lighter-shipping.test.mjs` (Expand)

Existing file already tests `resolveShippingFee` in 3 cases (L24–54). Add tests for:

1. **`normalizeShippingAddress(str)`**:
   - Vietnamese diacritics (`"Đà Nẵng"` -> `"da nang"`, `"đường Nguyễn Văn Linh"` -> `"duong nguyen van linh"`).
   - Trimming and case folding.
2. **`shippingCodeForAddress(address)`**:
   - `"Đà Nẵng"`, `"da   nang"`, `"danang"`, `"123 Nguyen Van Linh, Da Nang"` -> `"da-nang"`.
   - `"TP HCM"`, `"Ha Noi"`, `undefined`, `""` -> `"toan-quoc"`.
3. **`resolveShippingFee(address, fees, options)` boundary cases**:
   - `options.loading: true` -> `{ status: "loading" }`.
   - `options.error` truthy -> `{ status: "error" }`.
   - Address normalized length `< 3` (`""`, `"ab"`, `"  a  "`) -> `{ status: "unresolved", reason: "address_required" }`; length `=== 3` resolves.
   - Duplicate matching slug (`> 1`) or invalid fee (`fee < 0`, float `18000.5`, `NaN`, blank `_id`, non-string `name`) -> `{ status: "unresolved", reason: "configuration_invalid" }`.
   - Missing matching slug (`0` matches) -> `{ status: "unresolved", reason: "fee_unavailable" }`.
4. **`detectShippingFee` & `formatShippingFee`**:
   - `detectShippingFee` returns `ShippingFee` when resolved, `undefined` when unresolved.
   - `formatShippingFee(undefined)` -> `"—"`, `formatShippingFee(0)` -> `"0₫"`, `formatShippingFee(18000)` -> `"18.000₫"`.

### R3. `scripts/tests/lighter-order-contract.test.mjs` (Expand)

Existing file has 6 tests (L56–219). Add coverage for:

1. **`parseLighterOrderInput` validation error codes**:
   - `EMPTY_CART` (empty array, >100 items, non-array).
   - `DUPLICATE_ITEM` (duplicate `_key` or duplicate `product._ref:lighterType._ref`).
   - `INVALID_PHONE` (not 10 digits, contains letters/spaces).
   - `INVALID_EMAIL` (malformed email when provided; valid when omitted).
   - `INVALID_ADDRESS` (trimmed length `< 3`).
   - `INVALID_PAYMENT` (anything other than `"cod"` | `"bank_transfer"`).
   - `INVALID_SHIPPING` (anything other than `"da-nang"` | `"toan-quoc"`).
   - `INVALID_INPUT` (draft `_ref` starting with `"drafts."`, non-http(s) URLs, `quantity` <= 0 or > 9999 or non-integer, non-finite `designPreview` numbers).
2. **`authoritativeLighterOrder` pricing & config invariants**:
   - Multi-item order with different quantities crossing different `priceTiers` -> exact `item.subtotal === item.unitPrice * item.quantity`, `totalAmount === sum(subtotals)`, `finalAmount === totalAmount + shippingFee`.
   - Da Nang address -> `0` VND shipping (`finalAmount === totalAmount`), `paymentMethod: "bank_transfer"`.
   - `product.lighterTypeId !== lighterType._id` -> throws `LighterOrderError("ITEM_UNAVAILABLE", ..., 409)`.
   - Invalid tier config (empty `priceTiers`, duplicate tier `quantity`, `price <= 0` or float) -> throws `LighterOrderError("CONFIGURATION_ERROR", ..., 503)`.
3. **`semanticLighterOrderInput` determinism**:
   - Equivalent orders with reversed `items` array order produce identical serialized string.
   - `OrderLighter` (persisted) vs `CreateOrderLighterInput` produce identical serialized string.

### R4. `package.json` Script

- Add `"test:unit": "node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/*.test.mjs"` (or scoped to the pricing/order unit test files; confirm whether all `scripts/tests/*.test.mjs` pass cleanly without `MIGRATION_SAFE_TEST=1` or external env).

## 5. Acceptance Criteria

- `pnpm test:unit` runs and passes 100% locally with `node:test`.
- `pnpm exec tsc --noEmit` passes.
- Zero changes to production pricing/order runtime behavior unless an actual bug (e.g., `getPriceTierOptions` in-place sort mutation or `NaN` quantity handling) is explicitly fixed and documented.
- No CI workflow or `release:local` gate modifications.
