# pricing-order-unit-tests Specification

## Purpose

Ensure `utils/priceCalculator.ts` handles non-finite inputs and tier sorting without caller mutation while preserving valid-input outputs, and provide a deterministic local `pnpm test:unit` runner for pure pricing and order suites.

## Requirements

### Requirement: Price and item total calculations guard against non-positive and non-finite inputs
`calculateUnitPrice` and `calculateItemTotal` SHALL return `0` for non-positive (`<= 0` quantity, `< 0` unit price) or non-finite (`NaN`, `Infinity`) numeric inputs, and `calculateUnitPrice` SHALL select the highest tier where `quantity >= tier.quantity` regardless of input tier ordering.

#### Scenario: Empty tiers, non-positive, or non-finite inputs
- **WHEN** `calculateUnitPrice` receives empty tiers, `quantity <= 0`, or non-finite `quantity` (`NaN`, `Infinity`), or `calculateItemTotal` receives negative or non-finite `unitPrice`/`quantity`
- **THEN** the function returns `0`

#### Scenario: Unsorted tiers and valid boundary quantities
- **WHEN** `calculateUnitPrice` receives unsorted `priceTiers` and a positive finite `quantity`
- **THEN** it returns the price of the highest tier with `quantity >= tier.quantity`, or the lowest tier price when `quantity` is below all tiers

### Requirement: Price tier options preserve caller array immutability
`getPriceTierOptions` SHALL return `{ quantity, price, label }` entries sorted ascending by `quantity` without mutating the caller's `priceTiers` array.

#### Scenario: Unsorted input array is not mutated
- **WHEN** `getPriceTierOptions` is called with an unsorted `priceTiers` array
- **THEN** it returns options sorted ascending by `quantity` with `{ quantity, price, label }` shape and leaves the input array in its original order

### Requirement: Local unit test runner executes pure pricing and order suites without network sockets
The package script `test:unit` SHALL execute the pure pricing, shipping, and lighter order `node:test` suites locally via `./scripts/register-typescript-loader.mjs` without requiring Miniflare, localhost socket binding, or external environment variables.

#### Scenario: Running pnpm test:unit locally
- **WHEN** a developer runs `pnpm test:unit`
- **THEN** `scripts/tests/price-calculator.test.mjs`, `scripts/tests/lighter-shipping.test.mjs`, and `scripts/tests/lighter-order-contract.test.mjs` run and pass locally
