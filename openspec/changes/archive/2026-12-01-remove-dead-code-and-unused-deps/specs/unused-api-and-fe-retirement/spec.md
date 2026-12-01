# Spec Delta

## ADDED Requirements

### Requirement: Retirement of unused ProductPageTemplate v2 variant and dead frontend modules
The product page template system SHALL support only active layout variants (`"v1"` and `"v3"`), removing `components/product-template/v2/*` and its exports while keeping `v1` (including its `index.ts` re-export) and `v3` intact. Verified zero-caller dead frontend modules SHALL also be removed.

#### Scenario: ProductPageTemplate and active modules compile cleanly without v2 or dead files
- **WHEN** `pnpm exec tsc --noEmit` and `pnpm lint` run after deleting `components/product-template/v2/*`, `api-client/productType.ts`, `utils/cart-routing.ts`, `models/price-laptop.ts`, `components/keychain-builder/preview/Preview3DFallback.tsx`, `components/keychain-builder/hooks/useImageTransform.ts`, and `components/keychain-builder/hooks/useOperationStatus.ts`
- **THEN** `ProductLayoutVersion` resolves strictly to `"v1" | "v3"`, `components/product-template/index.ts` continues exporting `ProductPageTemplate` and `ProductPageTemplateV1` with zero references to `product-template/v2`, and all `v1`, `v3` (including `v3/shared/theme`), and active keychain-builder modules compile without error

### Requirement: Removal of unused dependencies and redundant icon library
The application SHALL NOT declare `@hookform/error-message`, `react-icons`, `@next/third-parties`, or `cross-env` in `package.json`, and SHALL replace all active `react-icons` usages with MUI icon equivalents without visual or type regression.

#### Scenario: Product card action icon renders via MUI without type casts
- **WHEN** the homepage `/` renders `ProductCard` items
- **THEN** the card corner icon renders `@mui/icons-material/FilterNone` in white (`#fff`) inside the existing `<Icon>` wrapper without `as any` casts or `react-icons` imports

#### Scenario: Contact TikTok icon renders via MUI SvgIcon on /contact
- **WHEN** `LIST_CONTACTS` renders TikTok entries on `/contact`
- **THEN** `TikTokIcon` (built on MUI `<SvgIcon>` with `fill="currentColor"` and `sx={{ fontSize: 40 }}`) inherits the container color (`COLOR_CODE.WHITE`) and matches the sizing of sibling MUI contact icons without `as any` casts or `react-icons` imports

#### Scenario: Zero residual imports or unused package declarations remain in source directories
- **WHEN** searching source directories (`pages`, `components`, `data`, `api-client`, `utils`, `hooks`, `lib`, `server`, `store`, `models`, `scripts`) for `react-icons`, `@hookform/error-message`, `@next/third-parties`, `cross-env`, `ProductPageTemplateV2`, `product-template/v2`, and the 6 removed dead module names
- **THEN** zero matches exist in active or commented-out source code, and all 4 direct package declarations are absent from `package.json` and the `importers` section of `pnpm-lock.yaml` (with `cross-env@7.0.3` present only as a transitive dependency of `@react-three/drei`)

### Requirement: Baseline dependency and call-site manifest synchronization
The migration baseline manifests `artifacts/migration/baseline/dependencies.json` and `artifacts/migration/baseline/call-sites.json` SHALL reflect the removed packages and deleted modules without altering unrelated manifests.

#### Scenario: Refreshed manifests pass integrity validation
- **WHEN** regenerating `dependencies.json` and `call-sites.json` and running `pnpm migration:check-manifests`
- **THEN** `pnpm migration:check-manifests` passes with zero errors, `env-names.json` and `slugs.json` remain unchanged, and neither `dependencies.json` nor `call-sites.json` lists the 4 removed packages, `components/product-template/v2/*`, or any of the 6 deleted dead modules
