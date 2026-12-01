# Design

## Context

See `proposal.md` for motivation and scope. Investigation of the repository shows:
- `components/product-template/v2/` contains 7 files (`ContactSection.tsx`, `HeroSection.tsx`, `IntroductionSection.tsx`, `ProductGallery.tsx`, `ProductPageTemplateV2.tsx`, `TypesSection.tsx`, `WhyInutSection.tsx`) with zero callers outside `components/product-template/index.ts` and `components/product-template/ProductPageTemplate.tsx`.
- Six additional zero-caller dead source files exist:
  - `api-client/productType.ts` (`productTypeApi`, superseded by grouped catalog APIs)
  - `utils/cart-routing.ts` (`CART_ROUTES` and helpers, zero callers across the repo)
  - `models/price-laptop.ts` (`PriceLaptop`, zero callers)
  - `components/keychain-builder/preview/Preview3DFallback.tsx`, `components/keychain-builder/hooks/useImageTransform.ts`, `components/keychain-builder/hooks/useOperationStatus.ts` (zero callers)
  - *(Verified NOT dead: `utils/worker-sharp.ts` and `utils/browser-fs.ts` are aliased in `vite.config.ts`; `components/keychain-builder/image/backgroundRemovalDisabled.ts` is aliased in `next.config.js`; `components/keychain-builder/geometry/dieCut.worker.ts` is loaded via `new Worker(new URL(...))`.)*
- Four packages in `package.json` are unused or removable:
  - `@hookform/error-message` (`^2.0.1`, production) — 0 imports.
  - `@next/third-parties` (`^15.5.29`, production) — 0 imports (only a stale string in `scripts/migration/inventory-dependencies.mjs`).
  - `cross-env` (`^10.1.0`, devDependency) — 0 references in scripts or source (`cross-env@7.0.3` remains only as a transitive dependency of `@react-three/drei@10.7.9`).
  - `react-icons` (`^5.7.0`, production) — only 2 active imports (`HiDuplicate` in `components/home/product-card.tsx` and `AiFillTikTok` in `data/contacts/list-contacts.tsx`, both cast with `as any`) plus 1 commented-out import in `pages/san-pham/skin-laptop/[slug].tsx`.
- In `data/contacts/list-contacts.tsx`, both TikTok entries have `isShowInHomepage: false` (so `components/home/chot-don.tsx` filters them out); TikTok icons render exclusively on `/contact` (`pages/contact/index.tsx`), where sibling monochrome icons (`Facebook`, `Instagram`, `Phone`, `MapsHomeWork`, `ChromeReaderMode`) are MUI icons styled with `sx={{ fontSize: 40 }}` inheriting `COLOR_CODE.WHITE`. `list-contacts.tsx` also has an unused `COLOR_CODE` import on line 3.
- `scripts/migration/check-manifests.mjs` validates schema/sorting of `artifacts/migration/baseline/*`, while `dependencies.json` and `call-sites.json` currently record the deleted/uninstalled items.

## Goals / Non-Goals

**Goals:**
- Delete `components/product-template/v2/*` and clean up `ProductLayoutVersion` and barrel exports cleanly (preserving `export * from "./v1/ProductPageTemplateV1"`).
- Delete the 6 verified zero-caller dead source files.
- Remove `@hookform/error-message`, `react-icons`, `@next/third-parties`, and `cross-env` from `package.json` and direct `importers` in `pnpm-lock.yaml`, and drop the stale `"@next/third-parties"` entry from `scripts/migration/inventory-dependencies.mjs`.
- Replace both `react-icons` usages with type-safe MUI equivalents without `as any` casts.
- Keep `dependencies.json` and `call-sites.json` synchronized while avoiding noise in unrelated baseline files (`env-names.json`, `slugs.json`).

**Non-Goals:**
- Refactoring `components/product-template/v1/` or `v3/` (including `v3/shared/theme`), or modifying `models/cart.ts`.
- Touching `onnxruntime-web` (exact peer dependency of `@imgly/background-removal@1.7.0`) or `pages/api/telegram/send-order-notification.ts` (intentional HTTP 410 stub covered by `pnpm regression:safe`).
- Performing broader bundle/dependency optimizations (`axios`, `date-fns`, `lodash/cloneDeep`, `@sanity/block-content-to-react`, MUI barrel imports).

## Decisions

1. **Extend `unused-api-and-fe-retirement` capability without encoding PR guardrails as spec requirements**:
   - *Rationale*: `openspec/specs/unused-api-and-fe-retirement/spec.md` already defines requirements for retiring dead FE modules, unused packages, and keeping migration manifests in sync. Non-goal guardrails (`onnxruntime-web`, 410 notification stub) belong in `proposal.md` / `design.md` rather than `ADDED Requirements` in the spec so the main spec stays focused on durable behavior.
   - *Alternative considered*: Keeping a `Guarded retention` requirement in `spec.md` — rejected as redundant with existing regression contracts and noisy for long-term specs.

2. **Use `@mui/icons-material/FilterNone` inside the existing `<Icon>` wrapper in `components/home/product-card.tsx`**:
   - *Rationale*: `FilterNone` visually matches the overlapping-squares silhouette of `HiDuplicate` more closely than `ContentCopy`, and keeping the `<Icon>` wrapper with `sx={{ color: "#fff" }}` preserves existing positioning and DOM structure while removing `as any` and its `eslint-disable` comment.
   - *Alternative considered*: `ContentCopy` or removing `<Icon>` wrapper — rejected to minimize DOM and visual delta on homepage cards.

3. **Implement `components/icons/TikTokIcon.tsx` using MUI `<SvgIcon>`**:
   - *Rationale*: Wrapping the TikTok SVG path in MUI `<SvgIcon {...props}>` automatically supports `fill="currentColor"`, `sx={{ fontSize: 40 }}`, and standard `SvgIconProps` — matching `Facebook`, `Instagram`, `Phone`, `MapsHomeWork`, and `ChromeReaderMode` in `data/contacts/list-contacts.tsx`. (Unlike `MessengerIcon` and `ZaloIcon`, which use multi-color fixed fills and `{ width, height }`, TikTok is monochrome and inherits `currentColor` on `/contact`.)
   - *Alternative considered*: Plain `<svg>` with `{ width, height }` or `{ size }` — rejected because MUI `<SvgIcon>` is more consistent with all other monochrome icons in `list-contacts.tsx` and avoids sizing overrides if ever reused in another MUI container.

4. **Refresh only `dependencies.json` and `call-sites.json` via targeted scripts**:
   - *Rationale*: Running `node scripts/migration/inventory-dependencies.mjs && node scripts/migration/inventory-call-sites.mjs` updates the two manifests that reference `package.json` dependencies and deleted source files, without regenerating `env-names.json` or `slugs.json`.
   - *Alternative considered*: Running full `pnpm migration:inventory` or leaving baseline artifacts untouched — rejected to avoid either unrelated manifest churn or stale entries.

5. **Consolidated single-pass verification**:
   - Run a scoped `rg` residual check across source directories (`pages`, `components`, `data`, `api-client`, `utils`, `hooks`, `lib`, `server`, `store`, `models`, `scripts`) — excluding `docs/`, `openspec/`, and `tsconfig.tsbuildinfo` to avoid false positives — followed by `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm regression:safe`, `pnpm migration:check-manifests`, `pnpm build:vinext` (or `pnpm build` where local env supports it), and browser/DOM verification on `/` (`ProductCard` `FilterNone` icon) and `/contact` (`TikTokIcon`).

## Risks / Trade-offs

- **Risk**: `pnpm remove` updates `pnpm-lock.yaml` beyond the four target packages if transitive resolutions shift → **Mitigation**: Run `pnpm remove @hookform/error-message react-icons @next/third-parties cross-env` cleanly and review `git diff pnpm-lock.yaml` to ensure `onnxruntime-web` and `@imgly/background-removal` resolutions remain intact.
- **Risk**: Local `pnpm build:vinext` / `pnpm build` may require build-time env vars (e.g. Sanity/site env) not present in all local shells → **Mitigation**: Verify local env availability when running build; if env prevents full build, document exact status and run `tsc`, `lint`, `regression:safe`, `check-manifests`, and local dev browser check on `/` and `/contact`.
