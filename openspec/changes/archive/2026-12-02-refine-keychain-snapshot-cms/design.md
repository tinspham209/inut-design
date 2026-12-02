# Design

## Context

Keychain snapshot persistence spans two separate runtime and build boundaries in this repository:
1. **Next.js / Cloudflare Worker runtime** (`pages/api/keychain/designs/*`, `api-client/keychain-server.ts`, `utils/keychain/*`), which validates incoming `KeychainConfig` payloads (`validateKeychainServerConfig`), writes immutable `keychainDesign.<uuid>` documents to Sanity via `@sanity/client`, and hydrates snapshots back into `KeychainConfig` for `/builder/keychain?design=<id>` (`useLoadDesign` + `validateKeychainConfig`).
2. **Sanity Studio v2 workspace** (`sanity/`), an independent React 17 / `@sanity/form-builder` `^2.33.2` bundle configured via `sanity/sanity.json` under strict `pnpm` dependency resolution (direct Studio packages in `sanity/package.json` include `@sanity/base`, `@sanity/form-builder`, `@sanity/desk-tool`, `prop-types`, and `styled-components`, using `part:@sanity/...` imports as in `sanity/components/StatusSelectWithGuide.js`, without Next.js `@/` aliases or `NEXT_PUBLIC_*` env injection).

Currently, `sanity/schemas/keychainDesign.js` declares removed `material.edge` / `material.sheen` fields, broken multi-argument `Rule.valid(a, b, ...)` calls (Sanity v2 expects `Rule.valid([a, b, ...])`), redundant outer `design`/`legacy` fieldsets that push nested objects past Sanity v2's `level > 2` auto-collapse threshold, hardcoded dead die-cut constants (`paddingMm: 5`, `smoothness: 4`—ignored by `useDieCutGeometry.ts`, which uses `cutBorderPx`), and no quick-open builder link or Studio action guards. Because only pre-release test snapshots exist in the dataset, legacy compatibility shims can be removed cleanly instead of carrying permanent dual-shape technical debt. See `proposal.md` — *Why* for motivation and `specs/keychain-snapshot-cms/spec.md` for behavioral requirements.

## Goals / Non-Goals

**Goals:**
- Keep `SnapshotConfig` in Sanity aligned 1-to-1 with `KeychainConfig` (`config.material = { thicknessMm }`) so frontend state, API persistence, and read hydration share a single shape with zero dual-shape debt or rollback risk.
- Eliminate Studio v2 validation false positives, `level > 2` auto-collapse on critical production fields, misleading dead die-cut fields (`paddingMm`, `smoothness`), and empty `processedImage` placeholders.
- Provide a zero-DB-churn quick-open Builder link in Studio derived directly from `document._id` (`keychainDesign.<uuid>`) and lock down manual document creation/duplication while retaining manual snapshot deletion.
- Isolate Studio UI code strictly to packages declared in `sanity/package.json` so both root checks (`pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit`, `pnpm regression:safe`) and `pnpm --dir sanity build` pass cleanly.

**Non-Goals:**
- Persisting a redundant `builderUrl` field into Sanity documents or modifying public `/builder/keychain?design=<id>` routing and analytics query-stripping rules (`utils/keychain/privacy.ts`).
- Retaining hidden legacy schema fields or server fallback branches for deprecated pre-release test documents.
- Adding editable operator notes or workflow status fields to `keychainDesign` (snapshots remain strictly immutable customer design records).

## Decisions

### 1. Computed Studio quick-open input derived from `document._id` (`BuilderQuickOpenInput.js`)

Declare a top-level read-only UI field `builderQuickOpen` (`type: "string"`, `title: "Link mở nhanh thiết kế"`, `readOnly: true`, `inputComponent: BuilderQuickOpenInput`) at the top of `sanity/schemas/keychainDesign.js` without writing any URL field from the server.

Implement `sanity/components/BuilderQuickOpenInput.js` using direct Studio v2 dependencies already declared in `sanity/package.json`—`FormField` (`part:@sanity/components/formfields/default`), `withDocument` (`part:@sanity/form-builder`), `PropTypes` (`prop-types`), and `styled-components` (avoiding direct `@sanity/ui` / `@sanity/icons` imports, which are transitive packages not hoisted as direct dependencies in `sanity/node_modules` under `pnpm`).

The component derives the URL deterministically from `props.document?._id`:
1. Strip any `^drafts\.` prefix and match `^keychainDesign\.([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$` (case-insensitive).
2. Resolve `siteOrigin = (process.env.SANITY_STUDIO_SITE_URL || "https://inutdesign.com").replace(/\/+$/, "")` and construct `${siteOrigin}/builder/keychain?design=${uuid}`.
3. Render a read-only selectable URL display alongside **"Mở thiết kế ↗"** (`<a href={resolvedUrl} target="_blank" rel="noopener noreferrer">`) and **"Sao chép link"** (`navigator.clipboard?.writeText` inside `try/catch` with temporary `"Đã sao chép"` state, gracefully disabling actions when no valid UUID is present).

**Alternatives considered:**
- *Persist `builderUrl` on the server when saving `keychainDesign`*: Rejected because `_id` (`keychainDesign.<uuid>`) already encodes the immutable design ID deterministically; storing `builderUrl` creates a second source of truth, requires fallback logic anyway, and risks baking `http://localhost:3000` URLs into documents created during local development.
- *Import `@sanity/ui` and `@sanity/icons` directly in `BuilderQuickOpenInput.js`*: Rejected because neither package is listed in `sanity/package.json` under strict `pnpm` node_modules resolution, whereas `part:@sanity/...` + `styled-components` builds with zero dependency changes.

### 2. Allowlist-only `toSnapshotConfig` preserving `config.material.thicknessMm` and single-boundary normalization

Keep `config.material = { thicknessMm }` unchanged across frontend and Sanity storage while replacing shallow object spreading in `utils/keychain/snapshotConfig.ts` with a clean allowlist:

- **`toSnapshotConfig(config)`**:
  - Relies on `validateKeychainServerConfig` at the API boundary for type/range validation rather than performing blind `Number(...)` / `String(...)` / `Boolean(...)` coercion (which can turn missing optional values into `NaN`, `"undefined"`, or synthetic `false` booleans that shift SHA-256 fingerprints).
  - Explicitly picks canonical properties: `version`, `ringId`, mode-specific `shape` (`{ type: "frame", frameId }` or `{ type: "die-cut", paddingMm, smoothness }`), `sizeCm`, optional `cutBorderPx` (when `!== undefined`), `acrylicId`, `material: { thicknessMm: config.material.thicknessMm }`, `printSides`, `backMode`, allowlisted `front` (`image`, `processedImage`, optional `useProcessed`, and `transform: { xMm, yMm, scale, rotation, flipX }` without `url`/`processedUrl`), and `backCustom` **only when `config.backMode === "custom" && config.backCustom`**.
- **`hydrateSnapshotConfig(config)`**:
  - Keeps `material: { thicknessMm }` intact and attaches derived `url` and `processedUrl` via `sanityImageUrl(..., "design")` on `front` and (when present) `backCustom`.
- **Single normalization boundary & lifecycle cleanup**:
  - `pages/api/keychain/designs/index.ts` computes `canonicalConfig = toSnapshotConfig(config)` once and `digest = fingerprint(canonicalConfig)`, passing `canonicalConfig` into `saveSnapshotIdempotently(requestId, canonicalConfig, digest, keychainSnapshotRepository)` (removing `legacyDigest`).
  - `keychainSnapshotRepository.createIfAbsent(id, config)` writes `{ _id: id, _type: "keychainDesign", config }` directly without redundant `toSnapshotConfig` calls or legacy top-level fields.
  - `utils/keychain/snapshotLifecycle.ts` drops `requestFingerprint`, `legacyRequestFingerprint`, `configVersion`, and `createdAt`, checking idempotency via `createKeychainRequestFingerprint(toSnapshotConfig(snapshot.config)) === current`.
  - `pages/api/keychain/designs/[id].ts` reads `configVersion` directly from `(config as { version?: number }).version`.

**Alternatives considered:**
- *Flatten `config.material.thicknessMm` to `config.thicknessMm` in Sanity*: Rejected because it introduces permanent schema drift between `KeychainConfig` and `SnapshotConfig`, requires dual-shape hydration/preview code, and breaks rollback compatibility—whereas keeping `material: { thicknessMm }` with `options: { collapsible: false }` solves the Studio UI problem at the presentation layer.

### 3. Production-ordered Sanity Studio v2 schema with `level` control and hazard hiding

In `@sanity/form-builder@2.33.2` (`ObjectInput.js`), fields inside an object's `fieldset` receive `level + 2` (so fields inside `config`'s internal fieldsets render at `level = 3`, triggering Sanity v2's default `level > 2` auto-collapse unless overridden). Restructure `sanity/schemas/keychainDesign.js` accordingly:
- Set document-level `readOnly: true`, delete document `fieldsets` (`design`, `legacy`), delete all deprecated top-level fields, hidden face `url`/`processedUrl` fields, and `material.edge`/`material.sheen`, and remove all schema `validation` callbacks (`validateKeychainServerConfig` enforces write integrity).
- Provide localized `options.list` definitions on `sizeCm` (`3 cm`..`10 cm`), `ringId`, `acrylicId`, `material.thicknessMm` (`2 mm`, `3 mm`, `5 mm`), `printSides`, `backMode`, `shape.type`, and `shape.frameId`.
- Order fields by operator workflow:
  1. Top-level `builderQuickOpen` (`inputComponent: BuilderQuickOpenInput`).
  2. `config` (`options: { collapsible: false }`) with fieldset `specs` (`title: "Thông số Vật tư & Gia công"`, `options: { collapsible: false, columns: 2 }`): `sizeCm`, `ringId`, `acrylicId`, `material` (`title: "Độ dày vật liệu"`, `options: { collapsible: false }`, containing `thicknessMm` `"Độ dày mica (mm)"`), `printSides`, `backMode`.
  3. `config` fieldset `cutting` (`title: "Hình dạng & Đường cắt Laser"`, `options: { collapsible: true, collapsed: false }`): `shape` (`options: { collapsible: false }`, showing `type`, conditional `frameId` when `parent?.type === "frame"`, and setting `hidden: true` on both `paddingMm` and `smoothness` so hardcoded constants never mislead laser operators) and `cutBorderPx`.
  4. `front` (`title: "File in Mặt trước"`, `options: { collapsible: true, collapsed: false }`) and conditional `backCustom` (`title: "File in Mặt sau riêng"`, `hidden: ({ parent }) => parent?.backMode !== "custom"`, `options: { collapsible: true, collapsed: false }`): `useProcessed` -> `image` -> `processedImage` (`hidden: ({ parent }) => !parent?.processedImage` to suppress empty read-only upload boxes) -> `transform` (`title: "Vị trí & Tọa độ ảnh"`, `options: { collapsible: true, collapsed: true, columns: 2 }`).
  5. `version` (`hidden: true`).
- Update `preview` to select `shapeType`, `frameId`, `sizeCm`, `acrylicId`, `thicknessMm` (`config.material.thicknessMm`), `printSides`, `frontImage` (`config.front.image`), `frontProcessedImage` (`config.front.processedImage`), `useProcessed` (`config.front.useProcessed`), and `createdAt` (`_createdAt`), using `useProcessed && frontProcessedImage ? frontProcessedImage : frontImage` as `media` and `<sizeCm>cm · <Màu mica> · <thicknessMm>mm · <printSides> mặt · <createdAt vi-VN>` as `subtitle`.

**Alternatives considered:**
- *Keep `paddingMm` and `smoothness` visible when `shape.type === "die-cut"`*: Rejected because `useKeychainState.ts` hardcodes `paddingMm: 5, smoothness: 4` with no UI controls while `useDieCutGeometry.ts` uses `cutBorderPx`; displaying `"Khoảng viền cắt (mm): 5"` is a manufacturing hazard, yet the properties must remain in stored JSON so `validateKeychainConfig` passes on `/builder/keychain?design=<id>`.

### 4. Studio creation blocking and delete-only document actions

Lock down Studio document lifecycle entrypoints alongside `readOnly: true`:
- Add `"keychainDesign"` to `blocked` in `sanity/schemas/creativa/new-documents.js` so operators cannot create blank read-only snapshots from the top-bar `+` menu.
- Configure the `keychainDesign` item in `sanity/schemas/creativa/desk.js` with `S.documentTypeList("keychainDesign").initialValueTemplates([])` (matching `creativaOrder`) to hide the pane-level `+` button inside Desk Tool.
- Update `sanity/schemas/creativa/actions.js` so `props.type === "keychainDesign"` returns `actions.filter((action) => action.action === "delete")`, removing `publish`, `unpublish`, `duplicate`, `discardChanges`, and `restore` while preserving manual snapshot cleanup.

## Risks / Trade-offs

- **[Pre-existing test `keychainDesign.*` documents with removed legacy keys]** → Because `UnknownFields` in Sanity Studio v2 warns when stored JSON contains keys deleted from the schema (`edge`, `sheen`, `url`, top-level `requestFingerprint`), delete any leftover pre-release test `keychainDesign.*` documents in Sanity Studio or via Vision/CLI when deploying Studio.
- **[`scripts/tests/keychain-api.test.mjs` omitted from `pnpm test:unit` and `run-safe-regression.mjs`]** → Wire `scripts/tests/keychain-api.test.mjs` into both `package.json` (`test:unit`) and `scripts/migration/run-safe-regression.mjs` (`worker-runtime-apis`) so unit and release pipelines enforce snapshot contracts automatically.
- **[Clipboard API availability in restricted browser contexts]** → `BuilderQuickOpenInput` wraps `navigator.clipboard?.writeText` in `try/catch` and renders the resolved URL as selectable text so operators can always copy manually.

## Migration Plan

1. Update `utils/keychain/snapshotConfig.ts`, `utils/keychain/snapshotLifecycle.ts`, `api-client/keychain-server.ts`, and `pages/api/keychain/designs/{index,[id]}.ts` with canonical allowlisting and cleaned-up idempotency/read handlers.
2. Add `sanity/components/BuilderQuickOpenInput.js` and update `sanity/schemas/keychainDesign.js`, `sanity/schemas/creativa/new-documents.js`, `sanity/schemas/creativa/desk.js`, and `sanity/schemas/creativa/actions.js`.
3. Expand `scripts/tests/keychain-api.test.mjs` and register it in both `package.json` (`test:unit`) and `scripts/migration/run-safe-regression.mjs`; verify `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit`, `pnpm regression:safe`, and `pnpm --dir sanity build` pass.
4. Delete any leftover test `keychainDesign.*` records in the dataset if present, then deploy the web/Worker app and Sanity Studio (`cd sanity && pnpm deploy`).
5. **Rollback**: Because `config.material.thicknessMm` and `/builder/keychain?design=<id>` remain unchanged, rolling back either the web Worker or Sanity Studio bundle is 100% compatible with newly saved snapshots without data migration.
