# Design

## Context

Currently, `/builder/keychain` eagerly calls `POST /api/keychain/uploads` at four edit-time points: `useImageUpload`, `useBackImage`, `useBackgroundRemoval` (which also rejects non-`cdn.sanity.io` URLs), and the auto `die-cut` `useEffect` in `KeychainBuilder.tsx`. In addition, several UI/state assumptions are coupled to eager upload:
- `ImageUpload.tsx` duplicates MIME/size checks in `<input onChange>` before `onSelect`, bypassing unified validation and error analytics, while `KeychainBuilder.tsx` repeats those checks in `onImage`/`onBackImage` without emitting `keychain_custom_back` error events.
- `BackImageEditor.tsx` (`BackImageStatus`) flags any `blob:` URL as a failed temporary upload (`"Ảnh tạm chưa lưu trên Sanity..."`), shows `"Gỡ ảnh tạm"` only for `localOnly` URLs, and exposes `uploadStatus: "uploading"` alongside `BackControls.tsx`.
- `KeychainBuilder.tsx` gates `RemoveBackground` on `Boolean(face.image)` and `Boolean(face.processedUrl && face.processedImage)`, gates `selectFaceSource` on `Boolean(value?.processedImage && value.processedUrl)`, gates `dieCutExportReady` on `!localImageUrls.current.dieCutProcessed`, and nests `"Dùng ảnh gốc" / "Dùng ảnh đã tách"` inside `{enabled && ...}`—hiding source toggles on production where `NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED="false"`.
- `loadSanityImage.ts` caches `url -> Promise<HTMLImageElement>` indefinitely in a module `Map`, retaining decoded bitmaps for revoked `blob:` URLs.
- `exportReadiness.ts` defines unused dead helper `exportIsReady` and falls back to `face.url` when `useProcessed && !processedUrl`, diverging from `utils/keychain/validation.ts`.
- `useExportDesign.ts` clears `retryRef.current = null` after every successful export, does not seed loaded `?design=<id>` snapshots, and keeps stale `link` state after subsequent edits—creating duplicate `keychainDesign` documents when downloading multiple PNG scales/scopes (`1x`/`2x`/`3x`) or re-exporting an unmodified loaded design.

See `proposal.md` — *Why* for motivation and `specs/keychain-media-uploads/spec.md` for normative requirements.

## Goals / Non-Goals

**Goals:**
- Keep interactive editing 100% local via `blob:` URLs with zero `/api/keychain/uploads` calls before Export.
- Keep `blob:` URLs stable in React state throughout the editing session and build a `persistedConfig` copy only at Export time, avoiding `die-cut` re-tracing, `ExportDialog` preview reloads, CDN roundtrips, and `revokeObjectURL` render races.
- Upload `processedUrl` only when `useProcessed === true` (retaining both `image` and `processedImage` in that case, and skipping rejected cutouts when `useProcessed === false`), and skip `backCustom` completely when `backMode !== "custom"`.
- Deduplicate uploads per local `blob:` URL and reuse saved snapshots across unchanged canonical configurations in `useExportDesign`.

**Non-Goals:**
- Modifying `/api/keychain/uploads` or `/api/keychain/designs` server endpoints or Sanity Studio schemas.
- Adding background Sanity Media garbage-collection cron jobs.

## Decisions

### 1. Keep `blob:` URLs in Live React State & Build `persistedConfig` Only on Export

Keep locally created `blob:` URLs in `KeychainConfig` React state for the lifetime of that image slot in the tab session rather than overwriting `config` with `https://cdn.sanity.io/...` URLs after Export. During `onExport`, render the showcase PNG from the already-decoded preview first, then resolve a transient `persistedConfig` (with Sanity `image` refs + `cdn.sanity.io` URLs) purely for `saveKeychainSnapshot`.

- Whenever local `removeBackground` or auto `die-cut` writes a new local `processedUrl`, explicitly set `processedImage: undefined` so any prior loaded snapshot's `processedImage` ref is never paired with a newly generated local `blob:`.
- Update `selectFaceSource` in `KeychainBuilder.tsx` to check `Boolean(value?.processedUrl)` (instead of requiring `value?.processedImage`), and simplify `dieCutExportReady` to `dieCutReady`.

**Why over mutating React state to `cdn.sanity.io` after Export:**
- Overwriting `config.front.url` from `blob:` to `cdn.sanity.io` breaks `dieCutSource.sourceUrl === config.front.url` (`KeychainBuilder.tsx:64`), re-triggers the auto `die-cut` `useEffect`, invalidates `ExportDialog`'s open preview (`useEffect` on `renderPreview`), and forces 2D/3D canvases to re-download images already decoded in RAM.
- Keeping `blob:` stable in session state makes geometry and preview stability automatic and lets us delete the legacy `processedAssetSaved` workaround in `useKeychainState.ts` (`sessionReducer`) and `localImageUrls.current.dieCutProcessed`.

### 2. Instance-Scoped Local Media Store & Unified Validator (`deferredUpload.ts` + `loadSanityImage.ts`)

Replace the duplicate `useImageUpload.ts` and `useBackImage.ts` hooks (and `localImageUrls` ref) with `components/keychain-builder/image/deferredUpload.ts` exporting `createLocalMediaStore()`—a lightweight store backed by a single `Map<string, LocalMediaEntry>` (`{ file: File; uploaded?: KeychainUploadResponse; inflight?: Promise<KeychainUploadResponse> }`) instantiated via `useRef` in `KeychainBuilder` (and passed to `useBackgroundRemoval` / `resolveConfigForExport`, keeping unit tests completely isolated without module-level global state):
- **Unified validation before state commit**: Remove duplicate MIME/size checks from `ImageUpload.tsx` and inline checks from `KeychainBuilder.tsx` (`onImage`/`onBackImage`) so every file selection goes through one async validator with a per-face `revision` guard (preventing out-of-order commits on rapid swaps, resets, or snapshot loads). Verify `image/png`, `image/jpeg`, or `image/webp`, `file.size <= 10 * 1024 * 1024`, decode via `loadSanityImage(blobUrl)`, and verify `0 < width * height <= 40_000_000` (matching `prepareSanityImageUpload`'s `MAX_SOURCE_PIXELS` up front instead of failing late at Export). Commit `dispatch("set-face", ...)` only after validation succeeds and the revision is still current; on any failure, revoke the candidate `blob:`, evict `imageCache`, preserve the previous valid face artwork, notify the user, and emit `trackKeychainAction("keychain_image_upload" | "keychain_custom_back", { result: "error" })` (emitting `"success"` on commit).
- **Local background removal**: Both `useBackgroundRemoval` and the auto `die-cut` `useEffect` read local `blob:` sources directly from the media store (falling back to `fetch(sourceUrl, { mode: "cors", credentials: "omit" })` for `https://cdn.sanity.io/images/...` URLs on loaded snapshots), wrap the resulting WebP `Blob` as a `File` in the store, and return `{ url: localBlobUrl }` with zero network uploads. Widen `uploadKeychainImage(file: File | Blob, filename?: string)` in `api-client/keychain.ts` for clean `Blob`/`File` interoperability.
- **Deterministic cleanup**: Replacing or removing a face/processed slot, loading `?design=<id>`, resetting, or unmounting revokes superseded `blob:` URLs via `URL.revokeObjectURL` and calls `evictCachedSanityImage(url)` in `loadSanityImage.ts` so `imageCache` does not leak `HTMLImageElement` instances.

**Alternatives considered:**
- *Module-level singleton `Map` or separate `Map<string, Blob>` + `WeakMap<Blob, KeychainUploadResponse>`*: A module-level singleton leaks state across React StrictMode remounts and unit tests, while multi-map indirection is unnecessary for at most 4 active slots when `createLocalMediaStore()` encapsulates lookup, in-flight deduplication, retry caching, and revocation cleanly.

### 3. Selective Parallel Asset Upload, Export Ordering & Session Snapshot Reuse (`resolveConfigForExport` + `useExportDesign`)

- **`resolveConfigForExport(config, store, uploadFn)`**:
  - Resolves required slots **concurrently via `Promise.all`**: `front.url` if `blob:` (reusing `entry.uploaded` or `entry.inflight`); `front.processedUrl` only when `front.useProcessed && front.processedUrl?.startsWith("blob:")` (if `!front.useProcessed && front.processedUrl?.startsWith("blob:")`, omits both `processedImage` and `processedUrl` from `persistedConfig` so rejected cutouts are never uploaded); and the same rule for `backCustom` **only when `config.backMode === "custom"`**, setting `backCustom: undefined` otherwise. Already-persisted `cdn.sanity.io` references pass through with zero uploads. Because each upload caches `entry.uploaded` immediately on resolve, a failure on one slot still preserves any sibling slot that succeeded for the next retry.
  - Verifies `getExportImageIssue(persistedConfig) === undefined` before snapshot persistence.
- **Ordered `exportDesign` & session snapshot `Map` in `useExportDesign`**:
  - Execute `render()` PNG **before** `resolveConfig()` -> `saveKeychainSnapshot(persistedConfig, requestId)`, ensuring render failures (e.g., canvas size caps at `3x`) abort before sending any upload or snapshot API calls.
  - Compute `fingerprint = createKeychainRequestFingerprint(toSnapshotConfig(persistedConfig))` (after `resolveConfig` populates real Sanity `_ref`s, since `toSnapshotConfig` strips `url`/`processedUrl`) and store entries in a session `Map<string, { id: string; url?: string }>` rather than a single `retryRef` cleared on success. Failed retries reuse the stored `id` (`!url`), and completed/revisited matching configs reuse `{ id, url }` with zero extra upload or snapshot API calls.
  - Expose `seedSnapshot(id: string, config: KeychainConfig)` wired to `useLoadDesign` (`?design=<id>`), pre-populating the session `Map` with `{ id, url: "/builder/keychain?design=" + id }` so exporting an unmodified loaded snapshot at another PNG scale/scope reuses the existing snapshot without creating a duplicate record.
  - Track the draft `session.revisions.config` (which ignores `set-view`/`set-preview` and increments on every actual config edit, including `blob:` image swaps) to clear stale `link` and `error` state whenever the draft is modified after an export, preventing `ExportDialog` from displaying an outdated `"Đã lưu snapshot"` link for unexported edits.

### 4. Draft Readiness & UI Control Alignment (`exportReadiness.ts`, `RemoveBackground.tsx`, `BackImageEditor.tsx`)

- **`exportReadiness.ts`**: Unify validation in one shared `getFaceIssue(face, required, hasLocalBlob?)` helper and remove dead `exportIsReady`. Keep `getExportImageIssue(config)` strict for persisted `cdn.sanity.io` snapshots by default, and expose `getDraftExportImageIssue(config, hasLocalBlob)` checking required active slots (`front.url`, `front.processedUrl` when `front.useProcessed`—returning `"missing"` if `useProcessed` is true without `processedUrl`, matching `validation.ts`—plus `backCustom` equivalents when `backMode === "custom"`), accepting either a valid matching `cdn.sanity.io` reference or a `blob:` URL satisfying `hasLocalBlob(url)`.
- **`RemoveBackground.tsx` & `KeychainBuilder.tsx`**: Pass `hasImage={Boolean(face.url)}` and `hasProcessed={Boolean(face.processedUrl)}`. Render `"Dùng ảnh gốc" / "Dùng ảnh đã tách"` whenever `hasProcessed` is `true` outside the `{enabled && ...}` guard so auto `die-cut` cutouts and loaded snapshots remain toggleable on production builds where manual AI removal is disabled; remove dead `"uploading"` status copy.
- **`BackControls.tsx`, `BackImageEditor.tsx` & `KeychainBuilder.tsx` copy**: Remove obsolete `uploadStatus` (`"uploading"`) props and the `localOnly` `"Ảnh tạm chưa lưu trên Sanity"` warning from `BackImageStatus` (retaining crop `>= 30%` warnings and validation errors, updating empty-state copy to `"Chưa có ảnh mặt sau."`, and showing `"Xóa ảnh mặt sau"` whenever `face?.url` is present to match front image removal), and update `KeychainBuilder` export error/readiness copy (`getExportInputs`, `onExport`, `ExportDialog` fallback) to remove obsolete `"ảnh Sanity đã tải xong"` wording.

## Risks / Trade-offs

- **[`/api/keychain/uploads` rate limit (`6` req / `60s` per IP)]** → Worst-case export (custom front + custom back both actively using `useProcessed: true`) sends 4 uploads; typical exports send 1–2; retries and multi-scale PNG downloads send 0.
- **[Memory growth from repeated trial image swaps]** → Slot-level replacement and unmount revoke `blob:` URLs and evict `loadSanityImage` cache entries immediately.
- **[Browser tab refresh drops un-exported local edits]** → Intentional ephemeral draft behavior; only exported snapshots persist to Sanity.
