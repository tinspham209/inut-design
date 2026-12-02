# Proposal

## Why

When users export a keychain mockup on `/builder/keychain`, the saved `keychainDesign` document in Sanity Studio suffers from broken validation rules (misusing Sanity v2 single-argument `Rule.valid(...)` with spread arguments and requiring removed `material.edge` / `material.sheen` fields), legacy compatibility clutter (`"Trường tương thích cũ"`), missing quick-open share links, deep `level > 2` object nesting that auto-collapses manufacturing fields, dead hardcoded die-cut fields (`paddingMm: 5`, `smoothness: 4`) that risk misleading laser operators, and unguarded Studio create/duplicate actions. Refining the canonical snapshot allowlist and Sanity Studio v2 presentation eliminates false validation errors and production hazards while keeping the stored configuration shape aligned 1-to-1 with `KeychainConfig`.

## What Changes

- **Studio quick-open Builder link derived from `document._id` (`BuilderQuickOpenInput`)**:
  - Add a custom Sanity Studio v2 read-only input component (`sanity/components/BuilderQuickOpenInput.js`) rendered at the top of `keychainDesign` documents via a UI-only field (`builderQuickOpen` / `"Link mở nhanh thiết kế"`), deriving `${SANITY_STUDIO_SITE_URL || "https://inutdesign.com"}/builder/keychain?design=<uuid>` directly from `document._id` (`keychainDesign.<uuid>`) with **"Mở thiết kế ↗"** (new tab) and **"Sao chép link"** actions—without persisting a separate URL field in Sanity JSON.
- **Remove legacy compatibility fields and dead server fallbacks**:
  - Delete the `"Cấu hình thiết kế"` (`design`) and `"Trường tương thích cũ"` (`legacy`) document fieldsets, deprecated top-level fields (`configVersion`, `frontImage`, `backImage`, `createdAt`, `requestId`, `requestFingerprint`), hidden face URL fields (`front.url`, `front.processedUrl`, `backCustom.url`, `backCustom.processedUrl`), and removed material fields (`material.edge`, `material.sheen`) from `sanity/schemas/keychainDesign.js`.
  - Clean up obsolete `legacyDigest`, `requestFingerprint`, and top-level `configVersion` fallback branches across `pages/api/keychain/designs/index.ts`, `pages/api/keychain/designs/[id].ts`, `api-client/keychain-server.ts`, and `utils/keychain/snapshotLifecycle.ts`, computing idempotency fingerprints directly from canonical `snapshot.config` at a single normalization boundary.
- **Allowlist canonical snapshot config aligned 1-to-1 with `KeychainConfig`**:
  - Remove all `Rule.required()`, broken multi-argument `Rule.valid(...)`, `Rule.min`/`max`, and `Rule.custom` constraints across `sanity/schemas/keychainDesign.js`, relying on server-side `validateKeychainServerConfig` on write and localized `options.list` definitions (`sizeCm` 3..10 cm, `ringId` `ring-01`..`ring-10`, `acrylicId`, `material.thicknessMm` 2/3/5 mm, `printSides` 1/2, `backMode`, `shape.type`, `shape.frameId`) for Studio display.
  - Update `toSnapshotConfig` in `utils/keychain/snapshotConfig.ts` to allowlist canonical `KeychainConfig` fields (preserving `config.material = { thicknessMm }` identical to frontend state without redundant primitive coercion), strip derived `url`/`processedUrl` and stray transient keys, and omit `backCustom` whenever `config.backMode !== "custom"`.
  - Keep `hydrateSnapshotConfig` in `utils/keychain/snapshotConfig.ts` focused strictly on re-attaching derived `cdn.sanity.io` preview URLs (`url`, `processedUrl`) from stored Sanity image references.
- **Production-first read-only CMS layout, hazard prevention, and Studio action guards**:
  - Keep the `keychainDesign` document `readOnly: true`, block manual creation in `sanity/schemas/creativa/new-documents.js` and `sanity/schemas/creativa/desk.js` (`initialValueTemplates([])`), and restrict document actions in `sanity/schemas/creativa/actions.js` to manual `delete` only (suppressing `duplicate`, `unpublish`, `publish`, `restore`, and `discardChanges`).
  - Order sections from highest to lowest production priority without `level > 2` auto-collapse:
    1. **Priority 1 (Top of document, uncollapsed)**: `builderQuickOpen` ("Link mở nhanh thiết kế") rendered with `BuilderQuickOpenInput`.
    2. **Priority 2 (`config` fieldset `specs` — "Thông số Vật tư & Gia công", `collapsible: false`, `columns: 2`)**: `sizeCm`, `ringId`, `acrylicId`, `material` (`options: { collapsible: false }`, containing `thicknessMm`), `printSides`, `backMode`.
    3. **Priority 3 (`config` fieldset `cutting` — "Hình dạng & Đường cắt Laser", `collapsible: true, collapsed: false`)**: `shape` (`options: { collapsible: false }`, showing `type` and conditional `frameId` while hiding hardcoded `paddingMm` and `smoothness` via `hidden: true`) and `cutBorderPx`.
    4. **Priority 4 (Print assets — expanded by default `collapsible: true, collapsed: false`)**: `front` ("File in Mặt trước") and conditional `backCustom` ("File in Mặt sau riêng", hidden when `backMode !== "custom"`), placing `useProcessed` first followed by `image`, `processedImage` (hidden when `!parent?.processedImage`), and default-closed 2-column `transform` ("Vị trí & Tọa độ ảnh", `options: { collapsible: true, collapsed: true, columns: 2 }`).
    5. **Priority 5 (Technical metadata)**: hide `version` (`hidden: true`).
  - Enrich Sanity Desk list `preview` to select the active front artwork (`processedImage` when `useProcessed === true`, falling back to `image`) and summarize production specs (`<sizeCm>cm · <Màu mica> · <thicknessMm>mm · <printSides> mặt · <createdAt vi-VN>`).

## Capabilities

### New Capabilities
- `keychain-snapshot-cms`: Canonical allowlist normalization, idempotent snapshot lifecycle, read-only production-prioritized Sanity Studio v2 schema/layout, quick-open builder link derivation, and Studio document action guards for immutable keychain design snapshots.

### Modified Capabilities
<!-- None: existing capabilities in openspec/specs/ (including pricing-order-unit-tests) keep all current requirements intact. -->

## Impact

- **Sanity Studio v2 (`sanity/`)**: `sanity/schemas/keychainDesign.js`, `sanity/components/BuilderQuickOpenInput.js`, `sanity/schemas/creativa/new-documents.js`, `sanity/schemas/creativa/desk.js`, and `sanity/schemas/creativa/actions.js` (requires Sanity Studio build/deploy and optional cleanup of pre-release test `keychainDesign.*` records).
- **Snapshot Persistence & Hydration**: `utils/keychain/snapshotConfig.ts`, `utils/keychain/snapshotLifecycle.ts`, `api-client/keychain-server.ts`, `pages/api/keychain/designs/index.ts`, and `pages/api/keychain/designs/[id].ts`.
- **Tests**: `scripts/tests/keychain-api.test.mjs`, `package.json` (`test:unit`), and `scripts/migration/run-safe-regression.mjs`.
- **Public Routes & Analytics**: Preserves existing `/builder/keychain?design=<id>` public URL contract and query-stripping analytics rules in `utils/keychain/privacy.ts`.
