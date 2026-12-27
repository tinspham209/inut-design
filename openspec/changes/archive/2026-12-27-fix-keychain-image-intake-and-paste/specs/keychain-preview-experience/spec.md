# Spec Delta

## MODIFIED Requirements

### Requirement: Unified picker, drag-drop, and targeted paste validation
The builder SHALL route file picker, drag-and-drop, clipboard paste, and optional gesture-triggered `"Dán ảnh"` reads through unified local validation, reject multi-file inputs explicitly, skip editable fields and modals, never fetch URLs from pasted text or HTML, run at most one processing pass per paste, and confirm before a paste or stage drop from a non-custom back view overwrites front artwork.

#### Scenario: Multi-file drop or picker input is rejected without overwriting valid art
- **GIVEN** a guest has a valid front image loaded on `/builder/keychain`
- **WHEN** the guest drops or selects multiple image files at once for that face
- **THEN** the builder displays an actionable Vietnamese message ("Mỗi lần chọn một ảnh cho mặt này.")
- **AND** the previously valid artwork remains intact with zero media uploads

#### Scenario: Targeted paste updates only the intended face and skips form fields and dialogs
- **GIVEN** a guest has an image on their clipboard while editing `/builder/keychain`
- **WHEN** the guest pastes while focus is inside a numeric or text input field or while a modal dialog is open
- **THEN** no face artwork is replaced
- **AND** when outside editable inputs and dialogs, pasting applies to `"backCustom"` only when viewing the back face with `backMode === "custom"`, directly to `"front"` when viewing the front face, and requests confirmation before overwriting `"front"` when viewing a non-custom back face

#### Scenario: Optional `"Dán ảnh"` button respects user gesture and handles permission denial gracefully
- **GIVEN** a browser that supports `navigator.clipboard.read`
- **WHEN** the guest opens `/builder/keychain` without clicking `"Dán ảnh"`
- **THEN** the builder performs zero eager clipboard permission requests on load
- **AND** when the guest clicks `"Dán ảnh"` and permission is denied or no image is present, the builder leaves current artwork untouched and guides the guest to use Ctrl/Cmd+V or `"Chọn ảnh"`

#### Scenario: A redirected replacement is confirmed once
- **WHEN** a paste or stage drop would replace front artwork while viewing a shared, white, mirrored or material back
- **THEN** the builder identifies the front and waits for confirmation, cancelling leaves the previous artwork intact and confirming commits exactly once with a face notice
- **AND** switching the target, variant or source while a read or confirmation is pending discards the stale result and releases only its unused candidate

#### Scenario: Clipboard representations and privacy
- **WHEN** a clipboard item contains several encodings of one image, multiple separate images are pasted, or only text and HTML are present
- **THEN** one image runs once, several images give one rejection and text or HTML triggers no fetch, mutation or clipboard logging
- **AND** a 3D camera preset cannot redirect a paste, and an ambiguous 3D destination requires explicit confirmation

### Requirement: Non-destructive background guidance for opaque and transparent uploads
The builder SHALL present plain-language alpha guidance without silently altering artwork, changing configuration choices or enabling gated AI models, suppress contradictory positive guidance while a downstream error is active, keep decoded artwork visible on stage during processing errors, and avoid repeating identical error text across stage, panel, and toast simultaneously.

#### Scenario: Opaque JPEG and transparent PNG receive appropriate guidance
- **GIVEN** a guest selects a valid opaque image or a transparent PNG for the front face
- **WHEN** local validation completes and either preview succeeds or downstream die-cut/background-removal fails
- **THEN** successful transparent PNGs highlight `"Cắt theo ảnh"` and opaque images explain solid-background options without external AI models
- **AND** when a downstream die-cut or background-removal error occurs, the decoded artwork remains visible on stage with a single clear error state, positive suitability copy such as `"phù hợp chọn Cắt theo ảnh"` is suppressed, and impossible border/size remedies are avoided

#### Scenario: A source or geometry failure has its own remedy
- **WHEN** the front is processing or fails after decoding in either preview mode
- **THEN** the current effective artwork remains visible without a stale contour, the builder identifies the affected face and blocks stale preview exports
- **AND** it distinguishes disconnected artwork, empty artwork and transient processing failures, offers a relevant remedy and retries the failed step only when retry can help

## ADDED Requirements

### Requirement: Revision-safe local recovery
The builder SHALL keep unconfirmed recovery edits local and isolated from committed designs, comparison and exported assets.

#### Scenario: A superseded editor finishes late
- **WHEN** a pending edit is cancelled, the source or variant changes, or the session resets before work finishes
- **THEN** no late result, message or success event alters the current design, and any unused temporary media is released
- **AND** export stays unavailable while editing and resumes only when the current committed revision passes the applicable checks
