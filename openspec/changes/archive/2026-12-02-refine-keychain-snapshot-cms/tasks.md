# Tasks

## 1. Canonical Snapshot Allowlisting & Lifecycle Cleanup

- [x] 1.1 Refactor `toSnapshotConfig` in `utils/keychain/snapshotConfig.ts` to allowlist canonical `KeychainConfig` fields (preserving `config.material = { thicknessMm }` without blind primitive coercion, normalizing `shape` by `frame` vs `die-cut`, stripping face `url`/`processedUrl` and unknown keys, and omitting `backCustom` whenever `config.backMode !== "custom"`) while keeping `hydrateSnapshotConfig` focused on deriving `cdn.sanity.io` preview URLs; verify hydrated outputs pass `validateKeychainConfig` for `frame`, `die-cut`, and custom-back configurations.
- [x] 1.2 Clean up `utils/keychain/snapshotLifecycle.ts`, `api-client/keychain-server.ts`, `pages/api/keychain/designs/index.ts`, and `pages/api/keychain/designs/[id].ts` to enforce a single `toSnapshotConfig` boundary, drop `legacyDigest` and deprecated top-level `requestFingerprint` / `configVersion` / `createdAt` fields, and compare idempotency via `createKeychainRequestFingerprint(toSnapshotConfig(snapshot.config))`; verify HTTP `201`, `200` replay, `409` conflict, and `GET` hydration response shapes remain intact.
- [x] 1.3 Update `scripts/tests/keychain-api.test.mjs` to cover canonical allowlisting (`material.thicknessMm` preservation, `backCustom` omission when `backMode !== "custom"`, unknown-key/URL stripping, idempotent re-normalization) and cleaned-up snapshot lifecycle, and register `scripts/tests/keychain-api.test.mjs` in both `package.json` (`test:unit`) and `scripts/migration/run-safe-regression.mjs`; verify `pnpm test:unit` exits 0.

## 2. Sanity Studio v2 Quick-Open, Production Schema & Action Guards

- [x] 2.1 Create `sanity/components/BuilderQuickOpenInput.js` using direct Studio v2 dependencies (`part:@sanity/components/formfields/default`, `part:@sanity/form-builder` `withDocument`, `prop-types`, and `styled-components`) to derive `${SANITY_STUDIO_SITE_URL || "https://inutdesign.com"}/builder/keychain?design=<uuid>` from `document._id` (`keychainDesign.<uuid>`) with **"Mở thiết kế ↗"** (new tab) and **"Sao chép link"** actions (gracefully disabled on non-matching IDs); verify `sanity/components/BuilderQuickOpenInput.js` passes Studio ESLint/Babel rules.
- [x] 2.2 Clean up `sanity/schemas/keychainDesign.js` by setting document-level `readOnly: true`, removing all `Rule.required()`, `Rule.valid(...)`, `Rule.min`/`max`, and `Rule.custom` validations, deleting the `design`/`legacy` document fieldsets, deprecated top-level fields, hidden face `url`/`processedUrl` fields, and `material.edge`/`material.sheen`, and adding localized `options.list` definitions for `sizeCm`, `ringId`, `acrylicId`, `material.thicknessMm`, `printSides`, `backMode`, `shape.type`, and `shape.frameId`; verify zero `validation` callbacks or legacy fields remain in `sanity/schemas/keychainDesign.js`.
- [x] 2.3 Order `sanity/schemas/keychainDesign.js` in production priority—top-level `builderQuickOpen` (`BuilderQuickOpenInput`), non-collapsible `config` with 2-column uncollapsed `specs` (including uncollapsed `material.thicknessMm`) and default-open `cutting` (`shape` uncollapsed with `paddingMm` and `smoothness` set to `hidden: true`, plus `cutBorderPx`), default-open `front` and conditional `backCustom` (`useProcessed` -> `image` -> conditional `processedImage` hidden when empty -> default-closed 2-column `transform`), hidden `version`, and active-artwork Desk `preview` (`processedImage` when `useProcessed === true`, plus `<sizeCm>cm · <Màu mica> · <thicknessMm>mm · <printSides> mặt · <createdAt vi-VN>`); verify `pnpm --dir sanity build` exits 0.
- [x] 2.4 Block manual creation of `keychainDesign` in `sanity/schemas/creativa/new-documents.js` and `sanity/schemas/creativa/desk.js` (`initialValueTemplates([])`), and restrict `keychainDesign` document actions in `sanity/schemas/creativa/actions.js` to manual `delete` only; verify `pnpm --dir sanity build` exits 0.

## 3. Cross-Boundary Integration Verification

- [x] 3.1 Run `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit`, `pnpm regression:safe`, and `pnpm --dir sanity build` to confirm web/Worker snapshot handlers, test suites, and Sanity Studio v2 schema/actions integrate cleanly; verify all commands exit 0 with zero production side effects.

## Workflow follow-up

- Delete any leftover pre-release test `keychainDesign.*` documents in the Sanity dataset so removed legacy keys never trigger Studio unknown-field banners.
- Deploy Sanity Studio (`cd sanity && pnpm deploy`) alongside or after releasing the web/Worker application.
- Archive `refine-keychain-snapshot-cms` once implementation and verification are complete.
