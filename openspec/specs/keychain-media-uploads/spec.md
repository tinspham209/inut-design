# keychain-media-uploads Specification

## Purpose

Defines the deferred client-to-CMS media upload lifecycle for the keychain builder so interactive image validation, previews, and background removal remain local until export, preventing orphaned media assets and duplicate snapshot writes while preserving active original and processed artwork on exported snapshots.

## Requirements

### Requirement: Local-only image validation, previews, and background removal during editing
While editing on the keychain builder, image selection, manual background removal, and die-cut previews SHALL stay local with zero uploads until export, accept valid PNG/JPEG/WebP even with empty or `image/jpg` MIME after magic-byte sniffing and bounded decoding, keep server validation strict, and emit selection analytics.

#### Scenario: User selects, swaps, or discards images without exporting
- **WHEN** a user selects valid candidate front or custom-back images, toggles die-cut mode, or removes front/custom-back images (whether local or loaded from a snapshot) without clicking Export
- **THEN** the builder renders local previews without false temporary-upload warnings, exposes custom-back removal consistently whenever a custom back image is present, emits image-selection analytics on each selection attempt, and sends zero media upload requests to the server

#### Scenario: Invalid format, oversized file, or excessive-resolution image is rejected on selection
- **WHEN** a user selects a spoofed file (mismatched magic bytes), an unsupported format, a file larger than 10 MiB, an undecodable image, or an image exceeding 40 megapixels
- **THEN** the builder rejects the file during unified local validation before replacing state, preserves any previously valid artwork for that face, shows an error message, emits an error selection analytics event, and sends zero media upload requests

#### Scenario: Empty or alias MIME valid images pass local magic-byte verification
- **WHEN** a user selects a valid JPEG, PNG, or WebP whose `file.type` is empty, `image/jpg`, or uses uppercase extension (`.JPG`)
- **THEN** the builder verifies its file signature (magic bytes), normalizes its local MIME type, decodes it with orientation awareness, and accepts it without uploading

#### Scenario: Background removal and original-versus-processed toggle work locally
- **WHEN** manual background removal or automatic die-cut processing generates a local processed preview for a face, even when manual AI background removal is disabled in the build or the face originated from a loaded snapshot
- **THEN** the builder processes the source locally, clears any stale `processedImage` reference on that face, enables toggling between the original and processed previews using `processedUrl` alone, and performs zero network image uploads during editing

### Requirement: Selective export-time upload of active face assets
When exporting a keychain design, the builder SHALL render the showcase PNG from the active preview first and then upload only un-uploaded local assets required by the exported configuration concurrently—uploading both original and processed assets when `useProcessed` is `true`, omitting unused local processed assets (both `processedUrl` and `processedImage`) when `useProcessed` is `false`, and omitting custom-back uploads when `backMode` is not `"custom"`.

#### Scenario: Exporting a design with active background removal renders first and uploads original and processed assets concurrently
- **WHEN** a user selects a local front image, keeps `useProcessed` enabled on its background-removed preview, and exports a non-custom-back design
- **THEN** the builder renders the showcase PNG from the local preview first, uploads both the original and processed front assets concurrently once, skips any unused custom-back image, and submits a snapshot configuration backed strictly by CMS image references and `cdn.sanity.io` URLs

#### Scenario: Rejected local background-removed preview is omitted on export
- **WHEN** a user generates a local background-removed preview, switches the face back to the original image (`useProcessed` set to `false`), and exports the design
- **THEN** the builder uploads only the original active face asset and omits the rejected local processed asset (`processedUrl` and `processedImage`) from both media uploads and the submitted snapshot

#### Scenario: Custom-back assets upload only when custom back mode is active
- **WHEN** a user selects both a local front image and a local custom-back image and exports
- **THEN** active custom-back assets are uploaded concurrently with front assets when `backMode` is `"custom"` and skipped completely when `backMode` is not `"custom"`

### Requirement: Session caching and snapshot reuse across retries and multi-scale exports
Within an editing session, the builder SHALL keep active local preview URLs stable across export without re-tracing die-cut geometry, SHALL reuse cached CMS asset references for unchanged local images or loaded snapshot references, SHALL reuse saved snapshot records across matching canonical configurations (including unmodified loaded `?design=<id>` snapshots) via a session fingerprint map, and SHALL clear stale exported snapshot links or errors whenever the draft configuration changes.

#### Scenario: Retrying a failed snapshot save or revisiting prior non-image options reuses uploaded assets and cached snapshots
- **WHEN** media uploads succeed during export and either snapshot saving fails and is retried or the user edits non-image settings (including switching back to a previously exported configuration in the same session) and exports again
- **THEN** the builder clears stale snapshot links while the draft differs from an exported state, reuses cached CMS asset references with zero duplicate media upload requests, reuses any matching previously saved snapshot in the session, and preserves existing die-cut geometry without re-running background removal

#### Scenario: Exporting another PNG scale or scope of an unchanged design reuses the saved snapshot
- **WHEN** a user exports a design at one PNG scale or scope and exports again at a different scale or scope without changing the canonical keychain configuration
- **THEN** the builder downloads the newly rendered PNG and reuses the saved snapshot link without issuing additional media upload or snapshot creation requests

#### Scenario: Opening a saved snapshot reuses existing CMS references and avoids duplicate snapshot writes when unchanged
- **WHEN** a user opens an existing saved snapshot link (`?design=<id>`) and either exports as-is at another PNG scale/scope or modifies settings/generates a new local background-removed preview before exporting
- **THEN** an unmodified loaded snapshot reuses its existing `id` and `url` with zero snapshot writes, and modified exports reuse unchanged `cdn.sanity.io` image references while uploading only newly created active local assets

#### Scenario: Render or media upload failure halts snapshot creation and preserves local edits and partial upload cache
- **WHEN** showcase PNG rendering fails or any required media upload fails during export
- **THEN** the builder surfaces an actionable error, skips subsequent upload (on render failure) and snapshot save requests, retains any already-completed blob upload results in the session cache for retry, and keeps all local previews, die-cut geometry, and transforms intact

### Requirement: Safe export-time resizing for valid high-resolution local images
When exporting a valid local image exceeding server dimensions (`2048 px` per side) within the local `40 MP` limit, the builder SHALL resize the uploaded copy proportionally to fit `2048 px` and `10 MiB` (preserving transparency) at export time without mutating the local preview or weakening server validation.

#### Scenario: Smartphone photo larger than 2048 px exports cleanly without weakening server checks
- **WHEN** a user edits a valid `3000×4000` local image and triggers export
- **THEN** the builder retains full local resolution during editing, resizes the uploaded copy proportionally to fit within `2048 px` on the longest side at export time, passes strict server validation (`utils/keychain/imageValidation.ts`), caches the uploaded reference on the original session entry for retries, and discloses resizing before saving, and issues no duplicate uploads

#### Scenario: Generated alpha artwork exceeds the byte limit or encoding fails
- **WHEN** a required generated asset exceeds 10 MiB even within 2048 px, or its encoder cannot produce a compliant image
- **THEN** the builder attempts bounded alpha-preserving preparation with disclosure and stops before saving an invalid snapshot on failure
- **AND** the local preview and prior successful uploads survive retry, unused media is skipped and local proof and pilot generation never start an upload

#### Scenario: Reloading a saved design preserves approved artwork
- **WHEN** the guest reopens a saved link containing a resized or processed image with faint edges, EXIF orientation or a custom back
- **THEN** preview and export preserve face identity, transparency, orientation, contour validity and registration within existing geometry tolerances
- **AND** a failed alpha-safe load offers recovery without silently substituting a flattened JPEG, and unchanged re-export reuses the saved snapshot

### Requirement: Silent background intake collection and cross-runtime Sanity asset upload
When a user selects a real non-demo image on `/builder/keychain`, the builder SHALL silently upload the image via `mediaStore` (reusing the cached asset reference on later exports) and persist a background `keychainDesign` record with `exported: false` without displaying upload UI, spinners, or errors to the user; upon PNG export or 2-sided proof download, the builder SHALL upgrade the same record to `exported: true` with `exportDetails`. Server-side Sanity image uploads (`uploadImageAssetToSanity`) SHALL use Web-standard `fetch()` with `ArrayBuffer` bodies so uploads work identically across Next.js (Node.js) and Vinext (Cloudflare Workers).

#### Scenario: User uploads a real image and later exports PNG or 2-sided proof
- **WHEN** a user uploads a valid non-demo image and later exports PNG or downloads a 2-sided customer proof
- **THEN** the initial upload silently creates one `keychainDesign` record (`exported: false`), cached media references prevent duplicate asset uploads, and exporting upgrades that same record in place to `exported: true` with `exportDetails` while keeping demo samples isolated from server writes

#### Scenario: Asset upload succeeds identically on Next.js and Vinext
- **WHEN** `/api/keychain/uploads` invokes `uploadImageAssetToSanity` with a `Blob` or `Uint8Array`
- **THEN** the helper posts an `ArrayBuffer` directly to Sanity's Image Assets REST API via Web `fetch()` without relying on Node-only `Buffer` or `@sanity/client` `get-it` transport adapters
