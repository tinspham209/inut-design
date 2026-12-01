# Tasks

## 1. Remove Dead Frontend Modules

- [x] 1.1 Delete `components/product-template/v2/` (7 files), remove `export * from "./v2/ProductPageTemplateV2";` from `components/product-template/index.ts` (keeping `export * from "./v1/ProductPageTemplateV1";`), and remove the `ProductPageTemplateV2` import, `case "v2":` branch, and `"v2"` union member from `components/product-template/ProductPageTemplate.tsx`.
- [x] 1.2 Delete the 6 verified zero-caller dead files: `api-client/productType.ts`, `utils/cart-routing.ts`, `models/price-laptop.ts`, `components/keychain-builder/preview/Preview3DFallback.tsx`, `components/keychain-builder/hooks/useImageTransform.ts`, and `components/keychain-builder/hooks/useOperationStatus.ts` (leaving `models/cart.ts` and config/worker-wired files untouched).

## 2. Replace `react-icons` Usages and Clean Up Dead Imports

- [x] 2.1 Replace `HiDuplicate as any` (and its `eslint-disable-next-line`) in `components/home/product-card.tsx` with `@mui/icons-material/FilterNone` inside the existing `<Icon>` wrapper with `sx={{ color: "#fff" }}`; create `components/icons/TikTokIcon.tsx` using MUI `<SvgIcon>` (`fill="currentColor"`), replace `AiFillTikTok as any` in `data/contacts/list-contacts.tsx` with `<TikTokIcon sx={{ fontSize: 40 }} />` and remove its unused `COLOR_CODE` import; and remove the commented-out `react-icons/ai` import in `pages/san-pham/skin-laptop/[slug].tsx`.

## 3. Uninstall Unused Dependencies and Sync Baseline Manifests

- [x] 3.1 Run `pnpm remove @hookform/error-message react-icons @next/third-parties cross-env`, remove the stale `"@next/third-parties"` entry from `scripts/migration/inventory-dependencies.mjs`, and verify `onnxruntime-web` and `@imgly/background-removal` remain intact in `package.json` and `pnpm-lock.yaml`.
- [x] 3.2 Refresh only `artifacts/migration/baseline/dependencies.json` and `artifacts/migration/baseline/call-sites.json` via `node scripts/migration/inventory-dependencies.mjs && node scripts/migration/inventory-call-sites.mjs`, confirming `env-names.json` and `slugs.json` are unchanged.

## 4. Consolidated Verification

- [x] 4.1 Run all checks in one pass: scoped `rg "react-icons|@hookform/error-message|@next/third-parties|cross-env|ProductPageTemplateV2|product-template/v2|productTypeApi|cart-routing|PriceLaptop|Preview3DFallback|useImageTransform|useOperationStatus" pages components data api-client utils hooks lib server store models scripts` (expect 0 matches), `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm regression:safe`, `pnpm migration:check-manifests`, `pnpm build:vinext` (or `pnpm build` if env supports it), and browser/DOM verification on `/` (`ProductCard` `FilterNone` icon in `#fff`) and `/contact` (`TikTokIcon` inheriting `currentColor` at `40px` with zero console errors).
