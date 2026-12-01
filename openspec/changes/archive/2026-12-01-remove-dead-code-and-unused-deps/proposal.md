# Proposal

## Why

Dead frontend modules (`components/product-template/v2/*` and 6 zero-caller files across `api-client/`, `utils/`, `models/`, and `components/keychain-builder/`), unused npm packages (`@hookform/error-message`, `@next/third-parties`, `cross-env`), and a redundant icon library (`react-icons`, used in only two places via `as any` casts) remain in the repository. Removing them shrinks the maintenance and dependency surface, eliminates `as any` lint workarounds, and keeps baseline manifests aligned without altering runtime behavior.

## What Changes

- Remove the dead `components/product-template/v2/` directory (7 files), remove its barrel export from `components/product-template/index.ts` (retaining `export * from "./v1/ProductPageTemplateV1"`), narrow `ProductLayoutVersion` (`"v1" | "v2" | "v3"` -> `"v1" | "v3"`), and remove the `case "v2":` branch in `components/product-template/ProductPageTemplate.tsx`. **BREAKING** only for any hypothetical external/out-of-repo caller passing `version="v2"` (zero callers exist in this repository).
- Remove 6 verified zero-caller dead source files:
  - `api-client/productType.ts`
  - `utils/cart-routing.ts`
  - `models/price-laptop.ts`
  - `components/keychain-builder/preview/Preview3DFallback.tsx`
  - `components/keychain-builder/hooks/useImageTransform.ts`
  - `components/keychain-builder/hooks/useOperationStatus.ts`
- Replace the 2 active `react-icons` usages with MUI equivalents, clean up the unused `COLOR_CODE` import in `data/contacts/list-contacts.tsx`, and remove the commented-out `react-icons` import in `pages/san-pham/skin-laptop/[slug].tsx`:
  - `components/home/product-card.tsx`: replace `HiDuplicate as any` with `@mui/icons-material/FilterNone` inside the existing `<Icon>` wrapper with `sx={{ color: "#fff" }}`.
  - `data/contacts/list-contacts.tsx`: replace `AiFillTikTok as any` with a new `components/icons/TikTokIcon.tsx` built on MUI `<SvgIcon>` (`fill="currentColor"`, `sx={{ fontSize: 40 }}`) matching the other monochrome MUI icons in `LIST_CONTACTS`.
- Uninstall 4 unused packages (`@hookform/error-message`, `react-icons`, `@next/third-parties`, `cross-env`) from `package.json` and update `pnpm-lock.yaml`; remove the stale `"@next/third-parties"` entry from `scripts/migration/inventory-dependencies.mjs`.
- Refresh only `artifacts/migration/baseline/dependencies.json` and `artifacts/migration/baseline/call-sites.json` using `inventory-dependencies.mjs` and `inventory-call-sites.mjs` so baseline manifests reflect the removals without touching `env-names.json` or `slugs.json`.
- **Explicit Guardrails / Out of Scope**:
  - Retain `onnxruntime-web` (`1.21.0`, exact peer dependency of `@imgly/background-removal@1.7.0`).
  - Retain `pages/api/telegram/send-order-notification.ts` (intentional HTTP 410 stub wired into manifest/contract/regression gates).
  - Retain config/worker-wired files (`utils/worker-sharp.ts`, `utils/browser-fs.ts`, `components/keychain-builder/image/backgroundRemovalDisabled.ts`, `components/keychain-builder/geometry/dieCut.worker.ts`).
  - Do not modify `components/product-template/v1/*`, `v3/*` (including `v3/shared/theme`), or `models/cart.ts`.
  - Do not perform heavy dependency refactors (`axios`, `date-fns`, `lodash/cloneDeep`, `@sanity/block-content-to-react`, or MUI barrel imports).

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `unused-api-and-fe-retirement`: Extend dead FE module and unused package cleanup requirements to cover retiring `components/product-template/v2/*` and 6 zero-caller dead modules, removing `@hookform/error-message`, `@next/third-parties`, `cross-env`, and `react-icons` (with MUI icon replacements), and refreshing `dependencies.json` + `call-sites.json` manifests.

## Impact

- **Components, Pages & Modules**: `components/product-template/v2/*` (deleted), `components/product-template/index.ts`, `components/product-template/ProductPageTemplate.tsx`, `api-client/productType.ts` (deleted), `utils/cart-routing.ts` (deleted), `models/price-laptop.ts` (deleted), `components/keychain-builder/preview/Preview3DFallback.tsx` (deleted), `components/keychain-builder/hooks/useImageTransform.ts` (deleted), `components/keychain-builder/hooks/useOperationStatus.ts` (deleted), `components/home/product-card.tsx`, `components/icons/TikTokIcon.tsx` (new), `data/contacts/list-contacts.tsx`, `pages/san-pham/skin-laptop/[slug].tsx`.
- **Dependencies & Scripts**: `package.json`, `pnpm-lock.yaml` (`@hookform/error-message`, `react-icons`, `@next/third-parties`, `cross-env` removed), `scripts/migration/inventory-dependencies.mjs`.
- **Migration Baseline Artifacts**: `artifacts/migration/baseline/dependencies.json`, `artifacts/migration/baseline/call-sites.json`.
- **Verification**: scoped `rg` residual check on source dirs, `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm regression:safe`, `pnpm migration:check-manifests`, `pnpm build:vinext` (or `pnpm build` where local env supports it), and browser/DOM verification on `/` (`ProductCard` `FilterNone` icon) and `/contact` (`TikTokIcon`).
