# Proposal

## Why

Pricing and order calculation (`utils/priceCalculator.ts`, `utils/shippingDetection.ts`, `utils/lighterOrder.ts`) enforce critical business invariants, yet `utils/priceCalculator.ts` currently has zero unit tests and `utils/shippingDetection.ts` / `utils/lighterOrder.ts` have gaps in boundary/error-code coverage. In addition, `utils/priceCalculator.ts` mutates caller-supplied `priceTiers` in place in `getPriceTierOptions` and allows `NaN`/`Infinity` quantities or prices to bypass `<= 0` / `< 0` guards.

## What Changes

- Capture a baseline output snapshot of `utils/priceCalculator.ts` valid-input behavior before editing, then verify identical outputs after the fixes.
- Fix two safe edge-case bugs in `utils/priceCalculator.ts`:
  - Copy `priceTiers` before sorting in `getPriceTierOptions` (`[...priceTiers].sort(...)`), preserving `{ quantity, price, label }`.
  - Guard against non-finite (`NaN`, `Infinity`) `quantity` and `unitPrice` in `calculateUnitPrice` and `calculateItemTotal` so they return `0`.
- Add `scripts/tests/price-calculator.test.mjs` covering every export of `utils/priceCalculator.ts`.
- Expand `scripts/tests/lighter-shipping.test.mjs` and `scripts/tests/lighter-order-contract.test.mjs` only for the uncovered gaps (avoiding duplication of existing assertions).
- Add `"test:unit"` in `package.json` scoped to the pure pricing/order unit test files for local execution only (no CI or `release:local` changes).

## Capabilities

### New Capabilities
- `pricing-order-unit-tests`: Safe edge-case guards in `utils/priceCalculator.ts` (`getPriceTierOptions` non-mutation and non-finite input guards) and deterministic local `pnpm test:unit` execution for pure pricing/order suites.

### Modified Capabilities
- *(None — existing `lighter-order-pricing-integrity` requirements remain unchanged.)*

## Impact

- Affected files: `utils/priceCalculator.ts`, `scripts/tests/price-calculator.test.mjs` (new), `scripts/tests/lighter-shipping.test.mjs`, `scripts/tests/lighter-order-contract.test.mjs`, `package.json`.
- Out of scope: `utils/spx/*` (`pnpm regression:spx`), Miniflare worker tests (`worker-api.test.mjs`, `commerce-transport.test.mjs`), CI workflows, and `release:local`.
