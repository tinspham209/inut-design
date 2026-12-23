# keychain-preview-experience Specification

## Purpose

Defines the guest-first artwork-to-PNG preview experience on `/builder/keychain`, ensuring first-time mobile artists and desktop sales users can try or upload artwork, understand faces and export behavior, recover from errors, and export accurate showcase PNGs and shareable links without requiring WebGL, accounts, or production profiles.

## ADDED Requirements

### Requirement: Guest-first entry with isolated local sample
The builder SHALL display primary own-image selection and a clearly labeled local INUT sample action on an empty `/builder/keychain` session, allow full local previewing (2D, 3D, pan/zoom, shape/ring/back/die-cut exploration) of the owned high-resolution sample, isolate the local sample from server snapshot uploads, and never let the sample overwrite a loaded `?design=<id>` snapshot or user-selected artwork.

#### Scenario: Empty session offers own-image upload and labeled local sample
- **GIVEN** a guest opens `/builder/keychain` with no `?design=<id>` query parameter
- **WHEN** the initial 2D preview loads
- **THEN** primary actions to select own artwork ("Chọn ảnh của bạn") and try a clearly labeled local sample ("Thử mẫu") are immediately visible without searching deep controls
- **AND** trying the sample renders the high-resolution owned local sample across 2D, 3D, transforms, and die-cut with zero media upload requests and blocks server snapshot saving until the guest chooses their own artwork

#### Scenario: Selecting own artwork replaces sample and loaded snapshot bypasses sample
- **GIVEN** a guest is viewing the local sample or opens a valid `?design=<id>` share link
- **WHEN** the guest selects a valid image for the front face or opens the share link
- **THEN** the front preview renders the real image or hydrated snapshot without sample interference
- **AND** selecting an invalid file while viewing a real image preserves the previous valid artwork

### Requirement: Unified picker, drag-drop, and targeted paste validation
The builder SHALL route file picker selections, drag-and-drop files, and targeted clipboard image pastes through unified local validation for the active target face, reject multi-file inputs with an explicit message, ignore clipboard paste events inside editable inputs or open modal dialogs, and clearly inform the user which face received pasted artwork when ambiguity could occur.

#### Scenario: Multi-file drop or picker input is rejected without overwriting valid art
- **GIVEN** a guest has a valid front image loaded on `/builder/keychain`
- **WHEN** the guest drops or selects multiple image files at once for that face
- **THEN** the builder displays an actionable Vietnamese message ("Mỗi lần chọn một ảnh cho mặt này.")
- **AND** the previously valid artwork remains intact with zero media uploads

#### Scenario: Targeted paste updates only the intended face and skips form fields and dialogs
- **GIVEN** a guest has an image on their clipboard while editing `/builder/keychain`
- **WHEN** the guest pastes while focus is inside a numeric or text input field or while a modal dialog is open
- **THEN** no face artwork is replaced
- **AND** when the guest pastes outside editable inputs and dialogs, the image is validated and applied to `"backCustom"` only when viewing the back face with `backMode === "custom"`, or to `"front"` otherwise (showing an explicit confirmation notice when updating the front face while viewing a non-custom back face)

### Requirement: Non-destructive background guidance for opaque and transparent uploads
The builder SHALL present plain-language guidance matching the uploaded image's transparency characteristics without silently altering user artwork, adding unapproved manual background-removal UI, changing existing configuration choices, or enabling gated AI background-removal models.

#### Scenario: Opaque JPEG and transparent PNG receive appropriate guidance
- **GIVEN** a guest selects a valid opaque image or a transparent PNG for the front face
- **WHEN** local validation and preview rendering complete
- **THEN** a transparent PNG highlights that "Cắt theo ảnh" (die-cut) can trace its silhouette, while an opaque image explains that its background remains included in a frame and notes that solid black/white backgrounds can try "Cắt theo ảnh" using existing local solid-background removal
- **AND** no external AI model is fetched and original image pixels remain recoverable

### Requirement: Action-first control hierarchy and resilient 2D/3D fallback
The builder SHALL prioritize artwork selection ahead of shape/ring/size controls on desktop, provide a spacious mobile preview paired with Bottom Sheet control groups without a fixed sticky footer, default to 2D without WebGL, and recover from both 3D initialization errors and runtime WebGL context loss back to 2D with full design and face preservation.

#### Scenario: Mobile guest edits key options via Bottom Sheet without a fixed sticky footer
- **GIVEN** a guest opens `/builder/keychain` on a narrow mobile viewport (360×800 or 390×844)
- **WHEN** the guest views the builder and edits artwork, shape, ring, back face, or material
- **THEN** the `60vh` preview stage and compact canvas controls (`PreviewToolbar`, 2D/3D header) remain uncluttered with no fixed bottom sticky footer obstructing the viewport
- **AND** a compact group launcher row below the preview (`Ảnh · Dáng & móc · Mặt sau · Chất liệu`) opens a Bottom Sheet (max height ~48vh) with a subtle backdrop so the preview remains visible above while editing, provides a clear Close control that restores keyboard focus to the triggering group button, places the Export section naturally below in document flow, and enforces ≥44×44 CSS px touch targets on primary action and sheet controls

#### Scenario: 3D initialization failure or runtime WebGL context loss falls back cleanly to 2D
- **GIVEN** a guest has configured a two-face design with a custom back image and opens 3D preview
- **WHEN** WebGL is unavailable on initialization or a runtime `webglcontextlost` event fires on the 3D canvas
- **THEN** the builder displays a clear fallback action back to 2D
- **AND** returning to 2D preserves the selected face, artwork, transforms, and showcase PNG export capability

### Requirement: Transparent export confirmation and actionable blocked states
The builder SHALL display a concise inline Vietnamese reason above the showcase PNG export action whenever export is not yet ready, SHALL keep the export button actionable so clicking it while blocked guides and navigates directly to the required remediation control, and SHALL disclose active face, hardware scope, resolution scale, save/share behavior, and a manual link-copy fallback inside the export dialog.

#### Scenario: Blocked export state explains why and guides directly to the missing input
- **GIVEN** a guest has no real front image, is viewing the local sample, is missing a custom back image while `backMode` is `"custom"`, or has a pending/failed die-cut calculation
- **WHEN** the guest views or clicks the export button
- **THEN** the builder shows a plain Vietnamese 1-line status above the button explaining the exact blocker
- **AND** clicking the button while blocked surfaces actionable guidance and directs the guest to the matching fix (opening front image selection, opening the `"Mặt sau"` Bottom Sheet or scrolling to the back panel, or highlighting the die-cut/frame option) instead of leaving an unresponsive disabled button

#### Scenario: Export dialog discloses active face, scope, and snapshot storage before confirmation
- **GIVEN** a guest opens the export dialog for a ready design while viewing the front or back face
- **WHEN** the dialog renders before the guest clicks confirm
- **THEN** the dialog clearly states the face being exported (`Mặt trước` or `Mặt sau`), the hardware scope (`Kèm khoen (móc khóa đầy đủ)` or `Chỉ miếng mica`), the scale preset, a simulation disclaimer, and a notice that confirming saves required images and configuration to create a shareable link
- **AND** after export succeeds, if clipboard write is unavailable or denied, the guest can still manually select and copy the generated link from a read-only field

### Requirement: Revision-safe async export and draft preservation on error
The builder SHALL bind each export execution to both the design revision and an active request identifier captured when export starts so advancing to a newer revision immediately unlocks export for the newer revision and discards late-arriving responses, downloads, links, errors, and success analytics from the superseded revision, while network or render failures preserve the local draft for retry.

#### Scenario: Late export response from revision A does not block or attach to revision B
- **GIVEN** an export request for design revision A is in flight
- **WHEN** design revision B becomes current before revision A's snapshot response resolves
- **THEN** the export UI immediately exits the pending state for revision B without waiting for revision A
- **AND** when revision A resolves or rejects later, its download, snapshot link, error state, and `keychain_export` success analytics are ignored for revision B
- **AND** no exported PNG or snapshot mixes artwork from one revision with geometry from another

#### Scenario: Network or render failure preserves draft and allows safe retry
- **GIVEN** a guest initiates PNG export and snapshot saving fails due to a network or server error
- **WHEN** the error is surfaced in the export dialog
- **THEN** the guest's local artwork, transforms, and die-cut geometry remain intact, no false success or stale link is displayed, and retrying reuses cached media uploads per `keychain-media-uploads`

### Requirement: Sample-isolated non-PII analytics and lazy initial load
The builder SHALL emit sanitized allowlisted analytics without duplicating events across GA4 and Umami, exclude local demo sample interactions and discarded stale exports from real-artwork upload and export funnel events, function when trackers are blocked, and avoid eager 3D or AI downloads during initial 2D entry.

#### Scenario: Demo sample exploration does not pollute real-artwork funnel metrics
- **GIVEN** a guest opens `/builder/keychain` and activates the local demo sample
- **WHEN** the guest previews the sample in 2D, 3D, or die-cut without choosing a real image
- **THEN** zero `keychain_image_upload` or `keychain_export` success events are emitted, zero 3D/GLB/AI bundles are eagerly downloaded during initial 2D entry, and zero artwork content, filenames, or snapshot IDs appear in any analytics payload
