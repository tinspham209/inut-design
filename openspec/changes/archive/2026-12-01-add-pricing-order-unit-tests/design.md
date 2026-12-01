# Design

## Context

See `proposal.md` for scope. Existing suites in `scripts/tests/*.test.mjs` use `node:test` + `node:assert/strict` with top-level `register("./scripts/typescript-loader.mjs", pathToFileURL("./"))`.

## Goals / Non-Goals

**Goals:**
- Verify zero regression on valid `utils/priceCalculator.ts` inputs via a before/after baseline comparison.
- Fix `getPriceTierOptions` in-place mutation and `NaN`/non-finite guards in `calculateUnitPrice` and `calculateItemTotal`.
- Cover all `utils/priceCalculator.ts` exports and the uncovered gaps in `lighter-shipping.test.mjs` and `lighter-order-contract.test.mjs`.
- Provide a fast, zero-socket `pnpm test:unit` script.

**Non-Goals:**
- Re-testing cases already covered in `lighter-shipping.test.mjs` and `lighter-order-contract.test.mjs`.
- Modifying `calculatePriceBreakdown`, `calculateCartTotal`, `calculateCartItemCount`, `utils/shippingDetection.ts`, or `utils/lighterOrder.ts`.
- Running Miniflare suites (`worker-api.test.mjs`, `commerce-transport.test.mjs`) in `test:unit`.

## Decisions

1. **Baseline-before-edit verification**: Before modifying `utils/priceCalculator.ts`, capture deterministic baseline outputs for all 8 exports across valid inputs (plus current `lighter-shipping.test.mjs` and `lighter-order-contract.test.mjs` results). After applying the two safe guards, re-run the same baseline inputs and assert exact equality on all valid-input outputs.
2. **Scope `test:unit` to pure pricing/order files**: `scripts/tests/price-calculator.test.mjs`, `scripts/tests/lighter-shipping.test.mjs`, and `scripts/tests/lighter-order-contract.test.mjs` avoid Miniflare localhost socket binding (`EPERM 127.0.0.1` in sandboxed environments).
3. **Preserve `{ quantity, price, label }` in `getPriceTierOptions`**: Matches actual `utils/priceCalculator.ts` callers (`LighterCard.tsx`, `pages/san-pham/lighters/[slug].tsx`) rather than the draft brief's `{ value, label, unitPrice }`.

## Risks / Trade-offs

- [Risk] `parseLighterOrderInput` throws `INVALID_INPUT` for empty/whitespace `deliveryAddress` (`" "`) before reaching `INVALID_ADDRESS` (`length < 3`) → [Mitigation] Test `INVALID_ADDRESS` with a 1–2 char non-whitespace string (e.g. `"ab"`).
- [Risk] `scripts/typescript-loader.mjs` strips types without type-checking → [Mitigation] Run `pnpm exec tsc --noEmit` alongside `pnpm test:unit`.
