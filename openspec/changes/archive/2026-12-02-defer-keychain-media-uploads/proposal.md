# Proposal

## Why

During interactive editing on `/builder/keychain`, selecting an image, running manual background removal, or toggling `die-cut` mode immediately uploads assets to `POST /api/keychain/uploads`, creating permanent `sanity.imageAsset` documents even when users swap trial images, test frames, or leave without exporting (as seen with `keychainDesign.2141811f-a8d1-4f24-bd9e-3004e52e63e4`, which references 2 assets while 4 unexported test edits left orphaned `refCount: 0` assets in Sanity Media). Deferring Sanity image uploads until Export—while keeping validated local `File`/`Blob` previews in state throughout the editing session—prevents orphaned media accumulation and preserves original-versus-processed artwork toggling on both live designs and saved snapshots.

## What Changes

- **Keep edits local via `blob:` preview URLs throughout the editing session**:
  - Replace eager edit-time uploads (`useImageUpload`, `useBackImage`, `useBackgroundRemoval`, and `KeychainBuilder` auto `die-cut` solid-background removal) with unified local image validation (MIME `png`/`jpeg`/`webp`, `<= 10 MB`, `<= 40 MP` source pixel limit, and canvas-safe decoding) backed by an instance-scoped session `blob:` media store (`createLocalMediaStore()`). Remove duplicate inline MIME/size checks in `ImageUpload` and `KeychainBuilder`, commit state only after async validation/decoding succeeds (preserving any existing valid artwork on rejection with a per-face revision guard), and emit `keychain_image_upload` / `keychain_custom_back` analytics on every validation outcome.
  - Keep `blob:` URLs stable in React state for the entire editing session (revoking and evicting from `loadSanityImage` cache only on replace, remove, reset, `?design=<id>` load, or unmount), clear any stale `processedImage` ref whenever a new local `processedUrl` is generated, and eliminate post-export CDN re-downloads, `ExportDialog` preview reloads, and `die-cut` geometry re-tracing by construction.
  - Enable `RemoveBackground` original/processed source toggles whenever `processedUrl` exists (even when `NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED` is `"false"` on production builds and without requiring `processedImage`), and replace obsolete `"Ảnh tạm chưa lưu trên Sanity"` / `"uploading"` states in `BackControls` and `BackImageEditor` with a consistent `"Xóa ảnh mặt sau"` action whenever a custom back image exists.
- **Selectively upload active face assets on Export with session & snapshot deduplication**:
  - At Export time, render the showcase PNG directly from the active preview **first**; only after rendering succeeds, construct a `persistedConfig` copy uploading un-uploaded local blobs required by the snapshot concurrently (`Promise.all`): `front.image` (plus `front.processedImage` only when `front.useProcessed === true`) and, only when `config.backMode === "custom"`, `backCustom.image` (plus `backCustom.processedImage` only when `backCustom.useProcessed === true`).
  - Cache `{ image, url }` per `blob:` URL (with in-flight deduplication and partial-success retention on failure) so export retries or subsequent edits/exports reuse existing Sanity assets, and maintain a session `Map<fingerprint, { id, url }>` in `useExportDesign` (seeded from `?design=<id>` on load and cleared of stale `link`/`error` state when `session.revisions.config` advances) so exporting additional PNG scopes/scales (`1x`/`2x`/`3x`) or revisiting prior configurations reuses saved `keychainDesign` snapshots without duplicate writes.
- **Separate draft export readiness from persisted snapshot validation**:
  - Allow initiating Export when active faces use registered local `blob:` URLs or valid `cdn.sanity.io` references (including hybrid loaded snapshots with local background-removed `blob:` previews), while keeping default `getExportImageIssue`, `validateKeychainConfig`, `validateKeychainServerConfig`, and `/api/keychain/designs` strictly enforcing `cdn.sanity.io` Sanity image references on persisted snapshots (and aligning `useProcessed` readiness with `validation.ts`, removing dead `exportIsReady`).

## Capabilities

### New Capabilities
- `keychain-media-uploads`: Deferred client-to-Sanity media upload lifecycle on `/builder/keychain`, covering local image validation, local `blob:` previews and background-removal toggling during editing, selective export-time upload of active original/processed face assets, and session-level asset/snapshot deduplication.

### Modified Capabilities
<!-- None: server-side upload decoding/rate-limit contracts in `worker-upload-and-rate-limit` and CMS snapshot contracts in `keychain-snapshot-cms` remain unchanged. -->

## Impact

- **Client Media & Readiness Helpers**: `components/keychain-builder/image/deferredUpload.ts` (new, replacing duplicate `useImageUpload.ts` and `useBackImage.ts`), `components/keychain-builder/image/loadSanityImage.ts`, `components/keychain-builder/image/exportReadiness.ts`, and `api-client/keychain.ts`.
- **Keychain Builder State, Hooks & Controls**: `components/keychain-builder/KeychainBuilder.tsx`, `components/keychain-builder/hooks/useKeychainState.ts`, `components/keychain-builder/hooks/useBackgroundRemoval.ts`, `components/keychain-builder/hooks/useLoadDesign.ts`, `components/keychain-builder/hooks/useExportDesign.ts`, `components/keychain-builder/controls/RemoveBackground.tsx`, `components/keychain-builder/controls/BackControls.tsx`, `components/keychain-builder/controls/BackImageEditor.tsx`, and `components/keychain-builder/controls/ImageUpload.tsx`.
- **Tests**: `scripts/tests/keychain-api.test.mjs` and `scripts/tests/keychain-render.test.mjs`.
- **Sanity Dataset & Server APIs**: Orphaned `refCount: 0` production test assets (`2026-11-24T15:16Z–15:29Z`) are already cleaned; `/api/keychain/uploads` and `/api/keychain/designs` contracts remain unchanged.
