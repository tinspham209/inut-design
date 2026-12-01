# unused-api-and-fe-retirement Specification

## Purpose

Quy định việc retire 4 API routes không còn dùng (`/api/costs/create`, `/api/income/create`, `/api/search`, `/api/creativa/orders/analytics-claim`), dọn toàn bộ dead FE modules/dependencies không có caller, và reconcile API baseline manifests (22 -> 18 routes) cùng manifest gate.

## Requirements

### Requirement: Retirement of unused API endpoints
Ứng dụng SHALL NOT expose các API routes không còn được FE sử dụng: `POST /api/costs/create`, `POST /api/income/create`, `GET /api/search`, và `POST /api/creativa/orders/analytics-claim`.

#### Scenario: Requests to retired API endpoints return HTTP 404 or 405 without side effects
- **WHEN** client gửi request tới `/api/costs/create`, `/api/income/create`, `/api/search`, hoặc `/api/creativa/orders/analytics-claim`
- **THEN** Worker SHALL trả về HTTP 404 (hoặc HTTP 405 trên `POST /api/creativa/orders/analytics-claim` do fallback sang route động GET-only `/api/creativa/orders/[publicId]`) và không thực hiện Sanity write hay search corpus computation nào

#### Scenario: Static public search continues working without /api/search
- **WHEN** user tìm kiếm trên trang `/search`
- **THEN** FE vẫn load và lọc dữ liệu bình thường từ `/search-index.json` mà không gọi `/api/search`

### Requirement: Cleanup of dead frontend modules and unused packages
Codebase SHALL NOT giữ các FE modules/hooks/components không có caller (`components/swr/*`, `utils/date.ts`, dead `api-client/*`, dead `hooks/*`, dead `components/common/*`) và dependencies chỉ phục vụ chúng.

#### Scenario: Zero broken imports or active callers remain after cleanup
- **WHEN** chạy static analysis (`pnpm lint`, `pnpm exec tsc --noEmit`) và production build (`pnpm build`, `pnpm build:vinext`) sau khi xóa các dead modules và packages
- **THEN** toàn bộ barrel exports (`hooks/index.ts`, `utils/index.ts`, `components/common/index.ts`) và active pages/components compile sạch không lỗi import

#### Scenario: Active routes pass before-and-after baseline comparison
- **WHEN** chạy compare (`scripts/migration/compare-browser-baseline.mjs`, dùng `--skip-before-404` nếu `before` có URL typo cũ đã sửa sang slug đúng) giữa evidence baseline chụp trước cleanup và runtime output sau cleanup trên các routes bị chạm (`/`, `/blog`, `/blog/<slug>`, `/search`, `/checkout/lighters`, `/contact/form`)
- **THEN** toàn bộ active routes hợp lệ từ `before` SHALL giữ nguyên HTTP 200, SEO metadata, semantic DOM structure, và không phát sinh console/runtime error mới; các route mới thêm hoặc route sửa từ URL 404 ở `before` SHALL đạt HTTP 200 và zero console error mới ở `after`

### Requirement: Reconciled API baseline manifest and integrity gate
Hệ thống migration manifests, fixtures, và `scripts/migration/check-manifests.mjs` SHALL đồng bộ đúng 18 active API routes và pass validation mà không phụ thuộc file speckit cũ đã xóa.

#### Scenario: API manifest and integrity checks pass with 18 routes
- **WHEN** chạy `pnpm migration:verify-apis` và `pnpm migration:check-manifests` sau khi retire 4 API routes
- **THEN** cả hai command SHALL pass với baseline count là 18 routes, zero missing-file errors, và không fail vì file `compatibility-decisions.md` cũ đã bị xóa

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
