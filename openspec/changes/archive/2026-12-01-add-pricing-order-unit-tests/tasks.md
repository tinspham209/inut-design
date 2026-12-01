# Tasks

## 1. Baseline & Price Calculator Guards

- [x] 1.1 Capture baseline results before any edits: run a quick baseline script (via `node --import ./scripts/register-typescript-loader.mjs`) recording valid-input outputs for all 8 exports of `utils/priceCalculator.ts` (`calculateUnitPrice`, `calculateItemTotal`, `calculateCartTotal`, `calculateCartItemCount`, `calculatePriceBreakdown`, `formatPrice`, `formatPriceTier`, `getPriceTierOptions`) and run existing `lighter-shipping.test.mjs` and `lighter-order-contract.test.mjs` to record passing baseline.
- [x] 1.2 Update `utils/priceCalculator.ts` to copy `[...priceTiers]` before sorting in `getPriceTierOptions` (keeping `{ quantity, price, label }`) and return `0` for non-finite (`!Number.isFinite(...)`) `quantity`/`unitPrice` in `calculateUnitPrice` and `calculateItemTotal`; re-run the baseline inputs from 1.1 and verify 100% identical outputs on all valid inputs, then remove any temporary baseline script/file and verify `pnpm exec tsc --noEmit`.
- [x] 1.3 Create `scripts/tests/price-calculator.test.mjs` covering all exports of `utils/priceCalculator.ts` (including unsorted tiers, non-mutation, `NaN`/negative/non-finite guards, and 1 basic default+clamp test for `calculatePriceBreakdown`); verify with `node --test scripts/tests/price-calculator.test.mjs`.

## 2. Shipping & Lighter Order Gap Coverage

- [x] 2.1 Expand `scripts/tests/lighter-shipping.test.mjs` for uncovered gaps only: `normalizeShippingAddress` (diacritics, `đ/Đ`, trim/case), `shippingCodeForAddress`, `resolveShippingFee` boundaries (`norm.length === 3`, `fee < 0`, float `fee`, blank `_id`, non-string `name`), `detectShippingFee`, and `formatShippingFee`; verify with `node --test scripts/tests/lighter-shipping.test.mjs`.
- [x] 2.2 Expand `scripts/tests/lighter-order-contract.test.mjs` for uncovered gaps only: `parseLighterOrderInput` (`INVALID_PHONE`, `INVALID_EMAIL`, `INVALID_ADDRESS` `"ab"`, `INVALID_SHIPPING`, `INVALID_PAYMENT`, `quantity > 9999` / float, non-finite `designPreview`), `authoritativeLighterOrder` (multi-item crossing `priceTiers`, Da Nang `0` VND + `bank_transfer`, `product.lighterTypeId !== lighterType._id` -> `ITEM_UNAVAILABLE`, duplicate tier `quantity` / float price -> `CONFIGURATION_ERROR`), and `semanticLighterOrderInput` with reversed `orderItems`; verify with `node --test scripts/tests/lighter-order-contract.test.mjs`.

## 3. Local Runner Script & Final Verification

- [x] 3.1 Add `"test:unit": "node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/price-calculator.test.mjs scripts/tests/lighter-shipping.test.mjs scripts/tests/lighter-order-contract.test.mjs"` to `package.json` without modifying CI or `release:local`.
- [x] 3.2 Run `pnpm test:unit` and `pnpm exec tsc --noEmit` and confirm 100% pass.
