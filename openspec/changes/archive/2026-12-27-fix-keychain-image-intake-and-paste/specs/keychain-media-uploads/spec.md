# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
