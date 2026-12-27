# keychain-preview-experience Specification

## Purpose

Defines the guest-first artwork-to-PNG preview experience on `/builder/keychain`, ensuring first-time mobile artists and desktop sales users can try or upload artwork, understand faces and export behavior, recover from errors, and export accurate showcase PNGs and shareable links without requiring WebGL, accounts, or production profiles.

## Requirements

### Requirement: Guest-first entry with isolated local sample
The builder SHALL display primary own-image selection and a clearly labeled local INUT sample action on an empty `/builder/keychain` session, allow full local previewing (2D, 3D, pan/zoom, shape/ring/back/die-cut exploration) of the owned high-resolution sample, isolate the local sample from server snapshot uploads, and never let the sample overwrite a loaded `?design=<id>` snapshot or user-selected artwork.

#### Scenario: Empty session offers own-image upload and labeled local sample
- **GIVEN** a guest opens `/builder/keychain` with no `?design=<id>` query parameter
- **WHEN** the initial 2D preview loads
- **THEN** “Chọn ảnh” is the sole prominent action and the clearly labeled local sample is immediately visible with a secondary sample selector
- **AND** trying the sample renders the high-resolution owned local sample across 2D, 3D, transforms, and die-cut with zero media upload requests and blocks server snapshot saving until the guest chooses their own artwork

#### Scenario: Selecting own artwork replaces sample and loaded snapshot bypasses sample
- **GIVEN** a guest is viewing the local sample or opens a valid `?design=<id>` share link
- **WHEN** the guest selects a valid image for the front face or opens the share link
- **THEN** the front preview renders the real image or hydrated snapshot without sample interference
- **AND** selecting an invalid file while viewing a real image preserves the previous valid artwork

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

### Requirement: Action-first control hierarchy and resilient 2D/3D fallback
The builder SHALL default to 2D preview, use a minimalist canvas-first layout with compact chrome and a `"Thêm"` overflow menu, expose at most one contextual primary action and progress alone while waiting, pair a spacious mobile canvas with a collapsible rounded tabbed Bottom Sheet and safe-area-aware CTA clear of crop handles, enforce `>= 44×44` CSS px mobile targets, and recover from WebGL failure back to 2D with `"Thử lại 3D"`.

#### Scenario: First-time guest sees minimal canvas-first entry with one clear action
- **GIVEN** a guest opens `/builder/keychain` on mobile (`360×800` or `390×844`) or desktop (`1366×768`) with no `?design=<id>` parameter
- **WHEN** the initial 2D preview renders
- **THEN** no WebGL context or eager 3D/GLB/HDR/AI request is created, the stage dominates the viewport with a small labeled `"Ảnh mẫu"` preview, a single `"Kéo thả hoặc dán ảnh"` prompt, and one prominent primary action (`"Chọn ảnh"`)
- **AND** secondary tools (`+ So sánh A/B`, `Kỹ thuật (nháp)`, stage backdrop, Reset) are tucked inside `"Thêm"` and zero competing `"Xuất PNG"` buttons compete while no real artwork is loaded

#### Scenario: Mobile guest edits key options via Bottom Sheet without a fixed sticky footer
- **GIVEN** a guest has loaded real artwork on a narrow mobile viewport (`360×800` or `390×844`)
- **WHEN** the guest interacts with the rounded Bottom Sheet tabs (`Ảnh`, `Kiểu cắt`, `Khoen`, `Mặt sau`, `Mica`)
- **THEN** only the active group renders (e.g., `Kiểu cắt` shows 2 shape chips, size quick chips, and a `Viền cắt` slider with right-aligned millimeter value), the keychain and hanging lug stay visible above the sheet, the sheet can collapse, visible primary interactive controls meet `>= 44×44` CSS px with zero horizontal overflow or toolbar clipping, the safe-area-aware action row stays within the sheet or editor without a separate viewport footer and never overlaps crop handles, and closing restores focus to the triggering control

#### Scenario: Desktop right panel keeps sticky primary CTA fully visible without clipping
- **GIVEN** a guest views `/builder/keychain` on desktop (`1366×768`)
- **WHEN** the builder transitions across empty, processing (progress only), recovery (`Chọn vùng cắt` / `Tách nền`), editing (`Dùng vùng này` / `Dùng ảnh này`), and ready (`Tải bản xem trước`) states
- **THEN** the stage occupies roughly two-thirds width, the contextual right panel displays the matching action or progress in a fully visible sticky footer (never clipped below the fold), color labels display without truncation (`"Xanh dương"`), and fixed-frame border controls display Vietnamese `"Viền cắt"`
- **AND** clicking `"Tải bản xem trước"` lets the guest choose between showcase PNG export (`ExportDialog`) and dual-face customer proof (`CustomerProofDialog`)

#### Scenario: 3D initialization failure or runtime WebGL context loss falls back cleanly to 2D
- **GIVEN** a guest has configured a two-face design with a custom back image and opens 3D preview
- **WHEN** WebGL is unavailable on initialization or a runtime `webglcontextlost` event fires on the 3D canvas
- **THEN** the builder returns automatically to 2D with a calm `"Thử lại 3D"` control
- **AND** the selected face, artwork, transforms, and export capabilities remain intact

### Requirement: Transparent export confirmation and actionable blocked states
The builder SHALL replace blocked downloads with an inline Vietnamese reason and direct remediation or progress, SHALL show the download chooser only for the current ready design, and SHALL disclose active face, hardware scope, resolution scale, save/share behavior, and a manual link-copy fallback inside the export dialog.

#### Scenario: Blocked export state explains why and guides directly to the missing input
- **GIVEN** a guest has no real front image, is viewing the local sample, is missing a custom back image while `backMode` is `"custom"`, or has a pending/failed die-cut calculation
- **WHEN** the builder evaluates the next action
- **THEN** the builder explains the blocker once at its fix location and shows progress alone for pending work
- **AND** when action is possible the primary control opens front selection, custom-back controls, background review, crop or the appropriate retry without exposing an unusable export action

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

### Requirement: Physically lit 3D acrylic and mapped hardware visualization
When the 3D preview is active, the builder SHALL render physically lit metallic hardware for mapped catalog rings anchored to the active acrylic hole in real-world millimeters alongside physically lit acrylic edges, while keeping front and back printed artwork color-stable and preserving illustrative simulation semantics.

#### Scenario: Mapped hardware renders interlinked 3D metal anchored to the acrylic hole
- **GIVEN** a valid frame or die-cut design across any supported size (3–10 cm) and thickness (3–5 mm) using a GLB-mapped ring (`ring-01`, `ring-03`, `ring-04` in silver, or `ring-07` in gold)
- **WHEN** the guest opens the 3D preview
- **THEN** the builder renders the jump ring oriented through the Ø4 mm acrylic hole, alternating 90°-rotated chain links without coplanar overlap, and the split ring scaled once from meters to millimeters independent of artwork size
- **AND** the active face orientation, hole position, and acrylic cut silhouette remain unchanged

#### Scenario: Clear and opaque acrylic show PBR edge reflections with color-stable artwork
- **GIVEN** a design with asymmetric front artwork and an active clear or opaque acrylic material
- **WHEN** the guest rotates the 3D model under the self-hosted HDRI environment
- **THEN** the extruded acrylic edges, bevels, and mapped metal hardware respond to environment reflections without exposing the HDRI as a visible scene background
- **AND** front and back printed artwork textures remain correctly oriented, sRGB-accurate, and unshifted by environment tone mapping

#### Scenario: Unmapped hardware uses 2D sprite fallback without implying SKU approval
- **GIVEN** a design using an unmapped ring (`ring-02`, `ring-05`, `ring-08`, `ring-09`, or `ring-10`)
- **WHEN** the guest opens the 3D preview
- **THEN** the builder renders the existing 2D sprite hardware representation for that ring while keeping PBR acrylic edges active
- **AND** no catalog ring changes its `approval: "unapproved-demo"` status or claims workshop manufacturing approval

### Requirement: Lazy 3D asset loading, async race protection, and graceful degradation
The builder SHALL defer all 3D GLB and HDRI requests until 3D preview activation, degrade cleanly to existing lighting, 2D sprite hardware, or 2D preview on asset or WebGL failure, protect active state against out-of-order async loads, and preserve demand-driven rendering without GPU resource leaks.

#### Scenario: Initial 2D editing fetches zero 3D hardware or HDRI assets
- **GIVEN** a guest opens `/builder/keychain` and edits artwork, shape, ring, size, or back options in the default 2D preview
- **WHEN** the guest has not activated the 3D preview
- **THEN** the browser issues zero network requests for `.glb` or `.hdr` keychain preview assets and performs zero media uploads before explicit export

#### Scenario: HDRI or GLB load failures degrade gracefully without losing design state
- **GIVEN** a guest activates the 3D preview while the HDRI environment or a hardware GLB fails to fetch or decode
- **WHEN** the asset error occurs
- **THEN** an HDRI failure falls back to directional and ambient lighting and a GLB failure falls back to the 2D sprite hardware representation (or returns cleanly to 2D on WebGL failure)
- **AND** the guest's artwork, active face, transforms, and showcase PNG export capability remain intact

#### Scenario: Rapid hardware switching and repeated remounting remain leak-free and demand-driven
- **GIVEN** a guest rapidly switches between mapped and unmapped rings, resizes the keychain during asset loading, or toggles between 2D and 3D repeatedly
- **WHEN** earlier async asset loads complete or components unmount
- **THEN** stale async responses are discarded so the latest selection always wins, isolated instance materials and temporary geometries are disposed without corrupting shared caches, and idle scenes render zero continuous animation frames

### Requirement: Visualization-only isolation from canonical design and export contracts
All 3D PBR lighting, environment maps, GLB hardware adapters, and client-side legacy-preview overrides SHALL remain strictly visualization-only and SHALL NOT mutate canonical keychain configuration, geometry revisions, showcase PNG rendering, media upload rules, or snapshot persistence.

#### Scenario: 3D viewing, HDRI failures, and legacy QA overrides do not alter canonical fingerprint or exports
- **GIVEN** an unchanged canonical design A
- **WHEN** the guest opens 3D preview, orbits the camera, experiences an HDRI/GLB fallback, or toggles `?legacy3d=1`
- **THEN** the canonical configuration, design fingerprint, geometry revision, and all six showcase PNG scope/scale outputs remain unchanged
- **AND** zero 3D environment, hardware GLB, or query-override metadata enters snapshot payloads or analytics events

#### Scenario: Legacy v1 share snapshots remain compatible with 3D visualization and 2D exports
- **GIVEN** an existing saved v1 `?design=<id>` snapshot link
- **WHEN** a user opens the link after the 3D visual upgrade
- **THEN** the design hydrates cleanly into 2D preview, supports optional 3D inspection with the mapped or sprite hardware representation, and preserves existing export and snapshot-reuse behavior

### Requirement: Audited 3D asset provenance and reversible legacy-renderer rollback
Every shipped third-party 3D asset SHALL be self-hosted under validated static-asset routing with documented license provenance and verified SHA-256 hashes, and disabling the 3D PBR feature switch SHALL immediately restore the legacy unlit 3D renderer without snapshot migration.

#### Scenario: Shipped 3D assets match verified provenance and routing allowlists
- **GIVEN** the repository prepares a production build with the 3D visual assets
- **WHEN** static asset routing and provenance checks run
- **THEN** only the three audited web-LOD MIT part GLBs and the CC0 1K HDRI are present in `public/keychain/3d/` with matching SHA-256 hashes and documented attribution notices, and Cloudflare static routing allowlists cover `.glb` and `.hdr` keychain assets

#### Scenario: Disabling the 3D PBR feature switch restores legacy 3D rendering without migration
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED` is set to `"false"` (or the client opens `/builder/keychain` with `?legacy3d=1`)
- **WHEN** a guest opens the 3D preview for a new or saved design
- **THEN** the builder renders the legacy unlit acrylic mesh and 2D sprite hardware with zero GLB or HDRI asset requests and requires no configuration or snapshot migration

### Requirement: Intentional 3D camera presets with visualization-only isolation
When the 3D preview is active, the builder SHALL provide quick camera presets for front, 3/4 oblique, and back views plus a camera reset control scaled to the active keychain dimensions, while keeping camera state strictly visualization-only, demand-driven, and isolated from active export face, canonical configuration, and snapshot persistence.

#### Scenario: Switching 3D camera presets frames the full keychain across supported sizes
- **GIVEN** a guest has opened the 3D preview for any supported frame or die-cut design across sizes 3–10 cm and thicknesses 2–5 mm
- **WHEN** the guest selects the Front, Oblique 3/4, or Back camera preset, or activates Reset View
- **THEN** the camera transitions immediately in a single demand-rendered frame to frame the acrylic body and attached hardware without clipping
- **AND** the selected preset reports its active state while manual orbiting clears preset selection without starting any recurring idle animation loop

#### Scenario: Camera presets and orbiting do not alter canonical design or export face
- **GIVEN** a guest has an unchanged design with active face set to Front (or Back)
- **WHEN** the guest switches between 3D camera presets, orbits manually, or resets the 3D camera
- **THEN** the canonical configuration, design fingerprint, geometry revision, active export face, and all six showcase PNG variants remain unchanged
- **AND** zero camera-preset metadata enters snapshot payloads or analytics events

### Requirement: Shared visualization-only stage backdrops for 2D and 3D inspection
The builder SHALL provide Dark (default), Neutral, and Light stage backdrops shared across both 2D and 3D previews so guests can inspect white ink, dark details, and transparent acrylic margins without exposing environment maps as a visible 3D background or altering exported showcase PNG pixels.

#### Scenario: Switching stage backdrops updates 2D and 3D preview stages consistently
- **GIVEN** a guest is inspecting artwork with white ink and transparent margins on `/builder/keychain`
- **WHEN** the guest switches the stage backdrop among Dark, Neutral, and Light and toggles between 2D and 3D preview
- **THEN** both 2D and 3D preview stages display the selected backdrop with readable overlay contrast while keeping 3D artwork sRGB color-stable and never exposing the HDRI environment as a visible background
- **AND** the chosen backdrop persists across 2D and 3D switches within the session without modifying canonical configuration or snapshot fingerprints

#### Scenario: Stage backdrops never alter showcase PNG exports or WebGL-disabled fallback
- **GIVEN** a guest has selected Neutral or Light stage backdrop and requests showcase PNG export (with WebGL enabled or disabled)
- **WHEN** any of the six showcase PNG scope and scale variants is rendered
- **THEN** the exported PNG retains its existing transparent background and pixel output unchanged from the default Dark backdrop
- **AND** when WebGL is unavailable or fails, the guest returns cleanly to 2D on the same backdrop with full PNG export capability

### Requirement: Accessible separation of model viewing and face-labeled artwork alignment
The builder SHALL separate stage viewing controls from printed artwork alignment controls into distinct labeled accessible groups, state clearly which artwork face alignment actions affect, support keyboard and reduced-motion operation, and maintain ≥44×44 CSS px primary touch targets on mobile without crowding the responsive preview or causing overflow.

#### Scenario: Model viewing and artwork alignment controls are clearly distinguished on desktop and mobile
- **GIVEN** a guest is viewing a design in 2D or 3D on desktop (1440×900, 1024×768) or mobile (390×844, 360×800)
- **WHEN** the guest inspects or operates the preview controls with touch, mouse, or keyboard
- **THEN** camera/view controls and printed artwork alignment controls appear in distinct labeled groups that identify whether edits target the front image or custom back image, and 3D guidance clarifies that dragging the canvas orbits the model rather than moving artwork
- **AND** primary interactive preview controls are keyboard operable with explicit pressed/current states, meet ≥44×44 CSS px touch targets on mobile without horizontal page overflow, and keep artwork and hardware visible above the collapsible sheet with an unobstructed action row

#### Scenario: The die-cut front stays registered during editing
- **GIVEN** die-cut mode with the front artwork as the edit target in 2D or 3D
- **WHEN** the guest uses a pointer, touch, keyboard, toolbar or reset
- **THEN** independent front pan and artwork zoom are unavailable with an explanation, while view zoom, orbit and view reset preserve the design
- **AND** rotating, flipping or resetting front orientation recomputes the cut around the oriented artwork exactly once per resulting orientation, with the lug at the top
- **AND** fixed-frame alignment and separate custom-back editing remain available and custom-back edits never reshape the front

#### Scenario: A late result cannot overwrite another orientation or variant
- **WHEN** the guest rotates A, flips B with the same source and rapidly switches between them during recomputation
- **THEN** each stage, comparison and output uses only its own current artwork and contour, and pending or failed results cannot be exported as current

### Requirement: Physically accurate 3D rear-face orientation across all back modes with 2D and PNG invariance
When rendering the 3D keychain rear cap, the builder SHALL orient printed artwork physically for every supported back mode while preserving asymmetric silhouette alignment, eliminating dual-sided clear-acrylic cross-face bleed-through in enhanced 3D, and isolating 3D viewing from 2D and showcase output. Rear 2D die-cut views SHALL mirror the physical silhouette and register the appropriate artwork to it.

#### Scenario: Custom back text reads forward in 3D while single-sided and mirrored modes stay silhouette-aligned
- **GIVEN** a design using an asymmetric frame or smooth die-cut silhouette tested across all five back modes (`through-acrylic`, `mirror-front`, `custom`, `white`, and opaque `material`)
- **WHEN** the guest views the rear face in 3D (in both enhanced PBR 3D and `?legacy3d=1` mode)
- **THEN** `custom` rear artwork (such as asymmetric text and directional arrows) reads forward with pan, rotation, and flip matching 2D expectations, `through-acrylic` and `mirror-front` display the single physical reverse orientation registered pixel-for-pixel with the front silhouette, and `white` and `material` render clean solid fills
- **AND** switching 3D modes leaves 2D and all six showcase PNG variants unchanged

#### Scenario: Asymmetric rear 2D views preserve the physical edge
- **WHEN** the guest views the back of an asymmetric die-cut design on the stage, a rear showcase PNG or the back column of the customer proof
- **THEN** the outline, clip, rim, hole and hardware attachment reflect together about the frame midline, with the technical cut, hole and draft mask aligned on the stage only
- **AND** through-acrylic and mirrored front preserve the entire reversed print and gap, custom text reads forward with natural drag and rotation, and white or material fills match the rear outline
- **AND** the view reflection never changes 3D texture orientation or pilot raster coordinates

#### Scenario: Enhanced 3D suppresses dual-sided clear-acrylic bleed-through while keeping borders transparent
- **GIVEN** a clear acrylic design configured in dual-sided `custom` or `mirror-front` mode versus single-sided `through-acrylic` mode
- **WHEN** the guest inspects both faces in enhanced 3D versus legacy `?legacy3d=1`
- **THEN** enhanced 3D renders dual-sided printed artwork cleanly opaque without opposite-face text bleeding through while preserving transparent clear-acrylic margins and the Ø4 mm hanging hole
- **AND** `through-acrylic` and `?legacy3d=1` retain their existing translucent cap behavior without affecting canonical configuration or snapshot compatibility

### Requirement: Session-only A/B variant comparison with isolated media lifecycles
The builder SHALL support comparing up to two in-session configuration variants (`Phương án A` and `Phương án B`) cloned from the active design with independent configuration, revision, die-cut, and reference-safe local media lifecycles, instant single-stage switching across 2D and 3D without mounting duplicate WebGL canvases, and a side-by-side 2D comparison view with difference summaries.

#### Scenario: Cloning Variant A into Variant B isolates edits and preserves shared local blobs when deleting A
- **GIVEN** a guest has loaded local artwork (or the local demo sample) in `Phương án A` on `/builder/keychain`
- **WHEN** the guest creates `Phương án B`, modifies shape, ring, acrylic, thickness, size, transforms, or artwork independently on one variant, switches between A and B, and later deletes `Phương án A`
- **THEN** edits on either variant never mutate the other variant's configuration or die-cut geometry
- **AND** deleting or replacing images on `Phương án A` never revokes a local object URL still referenced by `Phương án B`, leaving `Phương án B` fully previewable in 2D and 3D and exportable when backed by real artwork

#### Scenario: Side-by-side comparison modal shows static 2D renders and configuration differences without a second WebGL canvas
- **GIVEN** a guest has both `Phương án A` and `Phương án B` active with differing configuration choices (such as acrylic color, ring, shape, thickness, size, or back mode)
- **WHEN** the guest opens the `"Đối chiếu A/B"` comparison view and switches between A and B while viewing 2D or 3D
- **THEN** the builder displays side-by-side static 2D previews of A and B alongside a plain Vietnamese summary of configuration differences and one-click selection actions without mounting a second WebGL canvas
- **AND** switching `A ↔ B` on the main stage preserves the active 2D/3D mode, face view, stage backdrop, and 3D camera orientation

### Requirement: Active-variant-only export and canonical contract preservation during A/B comparison
When two variants exist in a session, the builder SHALL export showcase PNGs and save share snapshots strictly for the currently active variant with zero uploads for the inactive variant, SHALL disclose the active variant in the export dialog, and SHALL preserve canonical `KeychainConfig` v1, snapshot fingerprints, `?design=<id>` hydration, demo isolation, and non-PII analytics unchanged.

#### Scenario: Exporting the active variant never uploads or persists the inactive variant
- **GIVEN** a guest has distinct local configurations in `Phương án A` and `Phương án B` and selects `Phương án B` as active
- **WHEN** the guest opens the export dialog and confirms showcase PNG export
- **THEN** the export dialog identifies `Phương án B` alongside the active face, scope, and scale, renders and uploads only `Phương án B`'s required active assets, and issues zero uploads or snapshot writes for `Phương án A`
- **AND** the persisted snapshot payload contains only canonical `KeychainConfig` v1 fields with zero variant-list metadata, and switching to `Phương án A` clears `Phương án B`'s displayed export link while preserving session fingerprint snapshot reuse

#### Scenario: Opening a share link or resetting restores a clean single-variant session without sample interference
- **GIVEN** a guest opens a valid `?design=<id>` share link or triggers a full builder reset
- **WHEN** hydration or reset completes
- **THEN** the builder initializes a single `Phương án A` session cleanly without stale `Phương án B` state or orphaned local object URLs
- **AND** local demo samples remain freely comparable across A/B in 2D and 3D while remaining blocked from server snapshot saves and real-artwork analytics until replaced by real artwork

### Requirement: Static procedural 3D ball-chain visualization for catalog ring-06
When enhanced 3D preview is active and `ring-06` is selected, the builder SHALL render a static procedural instanced metallic ball-chain with a top barrel clasp anchored cleanly through the Ø4 mm acrylic hole in real-world millimeters, scaled independently of artwork size, demand-rendered with zero idle animation frames, and reversible to the 2D sprite via the existing legacy 3D switch.

#### Scenario: Procedural ball-chain clears acrylic thickness and lug geometry across sizes and frames
- **GIVEN** a valid frame or die-cut design using `ring-06` across any supported frame, size (3–10 cm), and thickness (2–5 mm)
- **WHEN** the guest opens the enhanced 3D preview and inspects front, oblique, back, and 90° side angles
- **THEN** the builder renders instanced metallic beads, connector links, and top barrel clasp passing cleanly through the Ø4 mm hole with positive clearance around the bevelled acrylic thickness and lug top wall, framed completely inside the default camera distance
- **AND** the scene remains strictly demand-rendered (`0` idle animation frames, zero physics loop, zero new binary asset downloads) and preserves `approval: "unapproved-demo"` in the catalog

#### Scenario: Legacy 3D switch restores 2D sprite fallback for ring-06 without migration
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED` is `"false"` or `/builder/keychain` is opened with `?legacy3d=1`
- **WHEN** a guest views `ring-06` in 3D preview
- **THEN** the builder renders the legacy 2D `RingPlane` sprite with zero procedural ball-chain geometry, zero GLB/HDRI fetches, and zero changes to 2D preview or showcase PNG exports

### Requirement: Accessible preview-first A/B comparison layout across desktop and mobile
The builder SHALL keep A/B comparison creation inside `"Thêm"` when only one variant exists, surface a compact `[PA A | PA B]` switcher in the top builder bar once a second variant is created, keep controls free of overflow with `>= 44×44` CSS px mobile touch targets, and maintain WCAG AA `>= 4.5:1` contrast across Dark, Neutral, and Light stage backdrops.

#### Scenario: Mobile and desktop layouts preserve preview-first ergonomics with A/B controls active
- **GIVEN** a guest opens `"Thêm"` and creates `Phương án B` on desktop (`1366×768`) or mobile (`390×844`, `360×800`)
- **WHEN** the guest switches between `Phương án A` and `Phương án B`, opens or closes `"Đối chiếu A/B"`, or deletes a variant
- **THEN** the top bar shows the compact `[PA A | PA B]` switcher with Vietnamese labels, keyboard focus restoration, explicit `aria-pressed` states, zero horizontal overflow, `>= 44×44` CSS px mobile touch targets, and WCAG AA `>= 4.5:1` contrast across all three stage backdrops

### Requirement: Local-only dual-face customer proof sheet rendering
The builder SHALL render a local-only dual-face customer proof PNG on an offscreen 2D canvas with front and back views side by side at the same scale across all five back modes, without WebGL dependency, server uploads, or automatic snapshot persistence.

#### Scenario: Dual-face proof renders front and back at identical scale without WebGL or uploads
- **GIVEN** a guest has loaded valid front artwork (and custom back artwork when `backMode` is `"custom"`) on `/builder/keychain`
- **WHEN** the guest opens the customer proof preview modal and downloads the proof PNG across any supported `backMode` (`through-acrylic`, `mirror-front`, `custom`, `white`, or opaque `material`)
- **THEN** the builder renders a landscape PNG on a light neutral `#eef1f5` stage showing both front and back views side by side at the same scale using offscreen 2D rendering with zero WebGL dependency
- **AND** zero media uploads and zero snapshot writes occur during proof preview or download, while existing showcase PNG export (`Xuất PNG`) and `?design=<id>` share links remain unchanged

### Requirement: Truthful proof metadata, INUT branding, and simulation disclosure
The customer proof sheet SHALL display only real values from the active configuration and catalog, label `sizeCm` honestly as a selected reference size pending B02 confirmation, identify hardware as illustrative, and place INUT branding and simulation disclaimers outside the artwork.

#### Scenario: Proof sheet displays factual configuration fields and non-intrusive simulation notice
- **GIVEN** a ready design using a frame or die-cut shape, catalog ring, acrylic material, thickness, and back mode
- **WHEN** the proof sheet is rendered for preview or download
- **THEN** the sheet header displays `INUT Design · Bản duyệt mẫu 2 mặt` and an explicit simulation notice (`ẢNH MÔ PHỎNG TRAO ĐỔI MẪU — KHÔNG DÙNG LÀM FILE IN / CẮT MÁY`) outside the artwork without overlaying a watermark on the artwork
- **AND** the specification block lists only factual active fields (active A/B variant label when comparing, shape/frame or die-cut border, `sizeCm` labeled as `tham khảo, chưa chốt chuẩn thành phẩm B02`, acrylic color and thickness, ring labeled `minh họa`, Vietnamese back-mode label, and local reference/timestamp) with zero pricing, MOQ, production promises, access URLs, or PII

### Requirement: Active-variant isolation, blocker enforcement, and revision-safe proof async flow
The customer proof flow SHALL enforce existing export blockers including demo-sample isolation, restrict preview and download to the active A/B variant, discard stale async renders on revision or variant changes, and emit non-PII analytics only after actual downloads.

#### Scenario: Demo sample or missing artwork blocks proof generation and routes to remediation
- **GIVEN** a guest is viewing the local demo sample, lacks front artwork, lacks `backCustom` in `"custom"` mode, or has pending die-cut geometry
- **WHEN** the guest views or triggers `"Tải bản duyệt 2 mặt"`
- **THEN** the builder blocks proof generation with the inline Vietnamese reason, navigates directly to the matching remediation control on click, and emits zero uploads or analytics events

#### Scenario: Active variant and revision guards prevent stale or cross-variant proof output
- **GIVEN** a guest has both `Phương án A` and `Phương án B` active and switches variants or edits configuration while proof rendering is in flight
- **WHEN** the earlier async render resolves after the revision or active variant changed
- **THEN** the builder discards the stale render result without mixing artwork or specs across variants, discloses the active variant in the proof modal, and records `keychain_export` with `variant: "customer-proof"` only on completed real-artwork downloads without duplicating GA4 and Umami events

### Requirement: Accessible preview-first customer proof entry across desktop and mobile
The builder SHALL expose `"Bản duyệt 2 mặt"` from the `"Tải bản xem trước"` chooser on both desktop and mobile while keeping primary mobile proof controls at `>= 44×44` CSS px touch targets with zero horizontal page overflow.

#### Scenario: Desktop and mobile layouts remain uncluttered and keyboard accessible with proof entry
- **GIVEN** a guest has a ready design on desktop (`1366×768`) or mobile (`390×844`, `360×800`)
- **WHEN** the guest clicks `"Tải bản xem trước"` and selects `"Tải bản duyệt 2 mặt"`
- **THEN** the existing local-only `CustomerProofDialog` opens with `>= 44×44` CSS px primary controls, readable contrast, and zero server uploads

### Requirement: Versioned unapproved-draft workshop profile and truthful mm/DPI technical metrics
The builder SHALL evaluate technical inspection metrics against a static versioned workshop profile explicitly marked `unapproved-draft` outside `KeychainConfig` v1, CMS snapshots, and catalog approvals, SHALL report physical bounds and hardware-lug dimensions truthfully without modifying the measured geometry or claiming factory sign-off, and SHALL compute effective source DPI for active front and custom-back faces without uploading media.

#### Scenario: Technical inspection discloses unapproved-draft status and separates coordinate bounds honestly
- **GIVEN** a guest or operator opens technical inspection for a frame or die-cut design across any supported size (3–10 cm) and thickness (2, 3 or 5 mm)
- **WHEN** technical measurements are displayed
- **THEN** the inspection view displays the profile revision and an explicit unapproved-draft status (`Bản kiểm tra nháp (chưa chốt chuẩn xưởng)`), never displays factory-ready claims such as `"Sẵn sàng in"` or `"Đạt chuẩn máy cắt"`, and leaves the active contour unchanged
- **AND** it reports finished cut bounds including the integrated lug (`mm`, noting unresolved commercial convention B02), actual artwork printable bounds (`mm`), material thickness (`mm`), hole diameter (`Ø4 mm`) and nominal Ø8 mm draft ear for die-cut or actual scaled lug width for fixed frames (B04/B12 pending), and truthful border metrics (`borderMm` for die-cut versus `cutBorderPx` scaling without fabricated mm conversion for frames)

#### Scenario: Effective source DPI reflects natural image pixels and active transforms without upsampling claims
- **GIVEN** a design with a high-resolution or low-resolution front image (and an optional custom back image when `backMode` is `"custom"` on clear acrylic)
- **WHEN** the user changes `sizeCm` or scales artwork where editing permits
- **THEN** the builder computes effective source DPI independently for each active face from its decoded natural pixel dimensions and actual rendered millimeter dimensions with zero server uploads, classifying `>= 250 DPI` as acceptable draft reference, `150–249 DPI` as warning, and `< 150 DPI` as draft error
- **AND** enlarging editable artwork lowers the reported effective DPI accordingly while clearly stating that upsampling showcase exports does not improve source image resolution

### Requirement: Isolated 2D technical layer overlays and alpha-accurate draft white-mask analysis
The builder SHALL provide individually toggleable 2D technical inspection overlays (cut path, hole and lug, draft white-mask preview, and face orientation) defaulting to OFF on entry, SHALL keep all overlay visibility state strictly transient and isolated from canonical configuration and export outputs, and SHALL compute draft white-mask coverage and hole-to-artwork overlap from actual artwork alpha across all five back modes without WebGL dependency.

#### Scenario: Toggling technical overlays renders only on the 2D stage without affecting canonical config or exports
- **GIVEN** a valid design on `/builder/keychain`
- **WHEN** the user enables technical inspection, toggles cut path, hole, draft white-mask, or orientation overlays in 2D (or switches from 3D to 2D via the one-click prompt), and then exports showcase PNGs or downloads the dual-face customer proof
- **THEN** technical overlays render pixel-aligned with the 2D preview only while inspection is enabled and remain off by default on page load
- **AND** toggling inspection or layers never mutates canonical `KeychainConfig` v1, never alters snapshot fingerprints, never embeds overlays into any of the six showcase PNG variants, the dual-face customer proof sheet, or 3D textures, and works fully when WebGL is disabled

#### Scenario: Draft white-mask preview respects intentional transparency, opaque white ink, hole exclusion, and back mode
- **GIVEN** a design using transparent PNG artwork containing empty transparent regions (`alpha = 0`), semi-transparent pixels (`1 <= alpha <= 249`), and opaque white pixels (`#ffffff`, `alpha = 255`), tested across supported `backMode` values
- **WHEN** draft white-mask inspection is evaluated
- **THEN** the analyzer preserves intentional transparent regions as uncovered, marks opaque artwork (including white pixels) as covered, excludes the `Ø4 mm` hanging hole, reports semi-transparent pixel presence pending workshop RIP confirmation (B06), adapts to the active `backMode` (`white`, `material`, `through-acrylic`, `mirror-front`, `custom`), and checks whether artwork pixels overlap the `Ø4 mm` hole region

### Requirement: Revision-bound non-blocking technical preflight engine
The builder SHALL run a deterministic technical preflight engine bound to the active profile revision, design revision, geometry revision, and active variant that surfaces structured Vietnamese issues with severities and remediations, while keeping technical preflight strictly non-blocking for all customer preview, showcase PNG, dual-face customer proof, share-link, and A/B comparison flows.

#### Scenario: Preflight reports structured Vietnamese issues tied to the active design revision
- **GIVEN** designs exercising missing artwork, demo sample, pending or failed die-cut geometry, opaque artwork, low source DPI, lug clearance discrepancy, hole-to-artwork collision, dual-face orientation, or empty

### Requirement: Automatic non-destructive import recovery, compact mobile UX, and sales-ready exports
On `/builder/keychain`, uploading a real image in die-cut mode SHALL automatically apply non-destructive solid-background removal when perimeter color agreement is uniform and non-destructive Smart Crop when disconnected artwork has a clear dominant subject (preserving 1-click Undo and manual re-edit without loops). The builder UI SHALL prioritize preview area with the INUT logo header, compact controls, a merged 2:1 `Chọn ảnh | Dán` row, a swipeable mobile bottom drawer, and compact top-right auto-fading toasts. The `Xuất ảnh` dialog SHALL open fullscreen on mobile with `Mặt trước | Mặt sau | Cả 2 mặt | Đường viền cắt` (cutline-only PNG with `Kèm khoen` disabled) and `200 / 300 (default) / 400 / 600 px/cm` presets, while the 2-sided proof dialog SHALL offer `Sáng / Trung tính / Tối` themes with sales-friendly copy free of internal technical codes and background-collection notices.

#### Scenario: Opaque solid-background and disconnected PNG imports preview immediately with non-destructive undo
- **WHEN** a guest imports an opaque solid-background image (such as a yellow-background illustration) or a transparent PNG with distant stray captions/page numbers
- **THEN** the builder automatically removes the uniform perimeter background or crops to the clear dominant subject so the 2D and 3D keychain preview renders immediately without hiding the keychain
- **AND** the guest retains full original artwork for manual `Chỉnh tách nền`, `Dùng ảnh gốc`, `Cắt lại`, or `Hoàn tác cắt` without re-triggering automatic recovery loops

#### Scenario: Export PNG and 2-sided proof dialogs optimize mobile ergonomics and sales presentation
- **WHEN** a guest opens `Xuất ảnh` or `Bản duyệt mẫu 2 mặt` on mobile or desktop
- **THEN** `Xuất ảnh` opens fullscreen on mobile with a top-right close icon, single-row scrollable `Mặt xuất` (`Mặt trước`, `Mặt sau`, `Cả 2 mặt`, `Đường viền cắt` drawing only pixel-aligned outer cutline and Ø4 mm hole with `Kèm khoen` disabled), `200/300/400/600 px/cm` buttons, and a compact dark success bar
- **AND** `Bản duyệt mẫu 2 mặt` supports `Sáng`, `Trung tính`, and `Tối` themes, places the color-shift note in the header, omits internal `B02`/`LOCAL-` codes and footer clutter, and maximizes front/back keychain preview area/semi-transparent white mask
- **WHEN** technical preflight runs for the active design revision
- **THEN** it returns structured issues referencing the active profile revision, design revision, geometry revision, and active variant using the defined Phase 4 issue codes (`PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `DEMO_SAMPLE_ACTIVE`, `ART_MISSING`, `GEOMETRY_PENDING`, `CONTOUR_DEGENERATE`, `ART_OPAQUE_DIECUT`, `SOURCE_DPI_LOW`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `BACK_ORIENTATION_UNCONFIRMED`, `WHITE_MASK_EMPTY`) with Vietnamese explanations, remediation hints, and actual-versus-threshold values where applicable

#### Scenario: Draft preflight errors and warnings never block customer preview, export, proof, or share links
- **GIVEN** a real-artwork design that triggers draft technical preflight errors or warnings (such as `SOURCE_DPI_LOW` below 150 DPI, `ART_OPAQUE_DIECUT`, `HOLE_CLEARANCE`, or `HOLE_ART_COLLISION`)
- **WHEN** the user previews in 2D or 3D, exports any showcase PNG preset, saves a `?design=<id>` share link, downloads the dual-face customer proof, or compares A/B variants
- **THEN** all customer flows remain fully actionable and succeed according to existing customer export readiness rules without being blocked by technical preflight
- **AND** zero new analytics events, zero PII fields, and zero unauthorized media uploads are introduced

### Requirement: Active-variant synchronization and revision-safe async inspection guards
When A/B variant comparison is active or configuration changes occur rapidly, technical inspection SHALL remain synchronized to the active variant, SHALL discard stale asynchronous image or mask inspection results from superseded revisions, variants, or faces, and SHALL keep the side-by-side A/B comparison modal free of technical overlays and extra WebGL canvases.

#### Scenario: Switching A/B variants or editing rapidly refreshes inspection safely without cross-variant bleed
- **GIVEN** a session with both `Phương án A` and `Phương án B` having different artwork resolutions, shapes, or sizes while technical inspection is open
- **WHEN** the user switches between `Phương án A` and `Phương án B`, deletes a variant, or edits size and transforms while asynchronous white-mask or source-dimension analysis is in flight
- **THEN** the inspection panel stays open, displays the active variant badge, immediately invalidates superseded async inspection results, and renders only measurements, preflight issues, and 2D overlays matching the latest active variant and revision
- **AND** opening `"Đối chiếu A/B"` continues to render clean static 2D previews with zero technical overlays and zero WebGL canvases

### Requirement: Accessible progressive-disclosure technical inspection across backdrops and viewports
The builder SHALL expose technical inspection (`"Kỹ thuật (nháp)"`) inside the `"Thêm"` menu defaulting to OFF, preserving compact viewport ergonomics, `>= 44×44` CSS px primary mobile touch targets, zero horizontal overflow, and WCAG AA `>= 4.5:1` contrast with non-color-only cues across all three stage backdrops.

#### Scenario: Desktop and mobile inspection UI and overlays remain legible and ergonomic across all three backdrops
- **GIVEN** a guest or operator opens `/builder/keychain` on desktop (`1366×768`) or mobile (`390×844`, `360×800`) across Dark, Neutral, and Light stage backdrops
- **WHEN** they open `"Thêm"`, toggle `"Kỹ thuật (nháp)"`, inspect layers/preflight items (plus `?pilot=1` internal pilot access when enabled), and close the inspection panel/sheet
- **THEN** the default guest screen stays uncluttered, mobile controls meet `>= 44×44` CSS px with zero horizontal overflow, focus returns to a visible trigger and overlays maintain readable double-stroke contrast across all three backdrops

#### Scenario: Technical inspection preserves pilot isolation
- **WHEN** either the allowed rollout mode or `?pilot=1` is absent
- **THEN** no pilot wording or controls appear in the customer menu or export chooser
- **AND** when both conditions are satisfied the internal action stays inside technical inspection and retains its independent eligibility checks

### Requirement: Internal-only workshop pilot entry and customer flow isolation
The builder SHALL gate all internal workshop pilot export controls behind `?pilot=1` inside the technical inspection panel, SHALL keep default customer routes and Panel 05 completely free of pilot UI, and SHALL run strictly locally with zero uploads, CMS writes, analytics changes, or WebGL dependency while preserving desktop and mobile ergonomics and accessibility.

#### Scenario: Standard customer routes hide all pilot export UI and preserve customer flows
- **GIVEN** a guest opens `/builder/keychain` or `/builder/keychain?design=<id>` without `?pilot=1` on desktop (`1440×900`, `1024×768`), tablet (`768×1024`), or mobile (`390×844`, `360×800`)
- **WHEN** the guest interacts with Panel `05`, mobile export actions, the stage utility bar, or opens `"Kỹ thuật (nháp)"`
- **THEN** zero pilot ZIP buttons, dialogs, or workshop pilot wording are rendered anywhere on the page
- **AND** existing 2D/3D preview, six showcase PNG exports, dual-face customer proof, `?design=<id>` loading, `?legacy3d=1`, A/B comparison, and cart flows remain unchanged

#### Scenario: Internal `?pilot=1` opens a dedicated local-only pilot dialog from technical inspection
- **GIVEN** an internal operator opens `/builder/keychain?pilot=1` (standalone or combined with `?design=<id>` or `?legacy3d=1`) across Dark, Neutral, or Light stage backdrops, including browsers without WebGL
- **WHEN** the operator opens `"Kỹ thuật (nháp)"` and activates the internal pilot export dialog via touch or keyboard
- **THEN** the builder opens a dedicated pilot export dialog separate from showcase PNG and customer proof dialogs, prominently displaying `INTERNAL_DRAFT_ONLY — CHƯA DUYỆT XƯỞNG`, active A/B variant identity when comparing, package file summary, and `>= 44×44` CSS px primary mobile actions with WCAG AA `>= 4.5:1` contrast and zero horizontal overflow
- **AND** opening, inspecting, generating, verifying, or downloading the pilot package issues zero media uploads, zero snapshot writes, zero new analytics events, and zero initial-load pilot bundle bytes on standard customer page loads

### Requirement: Separate pilot export eligibility gating without blocking customer flows
The builder SHALL evaluate internal pilot package eligibility independently of customer export blockers and existing Phase 4 preflight severities, SHALL hard-block pilot ZIP generation without a bypass checkbox when critical input or quality errors exist, SHALL allow internal pilot generation with explicit Vietnamese warnings for unresolved draft conditions, and SHALL leave all customer preview, showcase PNG, customer proof, share-link, and A/B flows completely unblocked.

#### Scenario: Critical input, geometry, low-resolution, or empty-mask errors hard-block pilot export only
- **GIVEN** an operator opens `/builder/keychain?pilot=1` with a design triggering any pilot hard-block condition: local demo sample active, missing front artwork, missing custom back artwork when `backMode` is `"custom"` on clear acrylic, pending or degenerate die-cut geometry, effective source DPI below `150 DPI` on an active printed face, empty front print white mask, or a source decode/memory limit error
- **WHEN** the operator views or attempts to generate the internal pilot ZIP package
- **THEN** pilot ZIP generation is hard-blocked with actionable Vietnamese issue explanations and zero bypass checkbox, and no ZIP archive is generated or downloaded
- **AND** on real-artwork designs blocked solely by pilot rules such as low source DPI (`< 150 DPI`), existing customer showcase PNG export and dual-face customer proof download remain fully actionable and succeed

#### Scenario: Unresolved workshop draft warnings allow internal pilot generation with full disclosure
- **GIVEN** an operator opens `/builder/keychain?pilot=1` with valid real artwork and geometry that meets pilot hard-block rules while still carrying unresolved draft/informational findings (`PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `BACK_ORIENTATION_UNCONFIRMED`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `ART_OPAQUE_DIECUT`, or `SOURCE_DPI_LOW` in `150–249 DPI`)
- **WHEN** the operator generates the internal pilot ZIP package
- **THEN** the dialog displays the active warning summary in Vietnamese, generates the verified `INTERNAL_DRAFT_ONLY` ZIP archive, and records all issues completely in `manifest.json` and `readme.txt`

### Requirement: INTERNAL_DRAFT_ONLY workshop pilot ZIP package contract
When pilot generation succeeds, the builder SHALL produce a compact ASCII-named `INTERNAL_DRAFT_ONLY` ZIP archive containing a flat sanitized millimeter cutline SVG, origin-registered `300 DPI` print and white-mask PNGs for all five `backMode` modes, the reused customer proof visual reference, a schema v1 SHA-256 `manifest.json`, and a Vietnamese `readme.txt`, with zero PII or unverified production, price, or MOQ claims.

#### Scenario: Millimeter cutline SVG prevents double-cut holes and normalizes fixed frame origins
- **GIVEN** a valid die-cut design or any of the 18 fixed frames across supported sizes (`3–10 cm`)
- **WHEN** the pilot package generates `cut/cutline.svg`
- **THEN** the SVG declares explicit millimeter `width` and `height`, `viewBox="0 0 <W> <H>"` at origin `(0, 0)`, zero nested `transform` attributes, exactly one closed outer cut contour in `id="cut-outer"` (never duplicating the embedded hole from die-cut paths), and exactly one `Ø4 mm` (`r="2"`) hanging hole in `id="cut-hole"` with neutral black `0.1 mm` draft stroke documented as pending `B08` without kerf compensation
- **AND** the SVG contains zero `<script>`, external URLs, `xlink:href`, `<image>`, `<foreignObject>`, `<style>`, `<text>`, `<filter>`, ring hardware, shadows, or UI overlays

#### Scenario: Origin-registered 300 DPI print and white-mask PNGs honor all five back modes without mockup artifacts
- **GIVEN** a valid design configured in any supported `backMode` (`through-acrylic`, `white`, `mirror-front`, `custom`, or opaque `material`)
- **WHEN** the pilot package generates raster layers under `print/`
- **THEN** every `print/*.png` shares the exact pixel dimensions `Math.round(W_mm * 300 / 25.4) × Math.round(H_mm * 300 / 25.4)` (within hard memory limits) mapped edge-to-edge to `cut/cutline.svg` `(0, 0)..(W, H) mm`, writes `300 DPI` `pHYs` resolution metadata, excludes the `Ø4 mm` hole, and contains artwork or white-mask pixels only with zero acrylic backdrop, hardware, shadows, cut strokes, watermarks, or cyan UI overlays
- **AND** `print/front.png` and `print/white-mask.png` are always emitted (using solid cut-shape fill minus hole for `backMode: "white"` and `#ffffff` opaque-on-transparent alpha threshold `16` otherwise), `print/back.png` is emitted only for two-sided print modes (`mirror-front` with `mirrorApplied: true` and `custom` with `mirrorApplied: false`), and `print/white-mask-back.png` is emitted only for `custom` back on clear acrylic

#### Scenario: Manifest, reused proof reference, and Vietnamese readme report B01–B13 honestly without PII
- **GIVEN** a verified pilot package generated from an eligible design
- **WHEN** `preview/proof.png`, `manifest.json`, and `readme.txt` are inspected
- **THEN** `preview/proof.png` matches the unchanged Phase 3 `1600×1080` dual-face customer proof classified as visual reference only (`role: "reference-proof"`) and no duplicate `preflight.json`, `technical-proof.png`, raw source file, DXF, PSD, or gloss mask is included
- **AND** `manifest.json` (`schemaVersion: 1`) records `releaseStatus: "INTERNAL_DRAFT_ONLY"`, `approval: "unapproved-draft"`, `operatorReviewRequired: true`, all unresolved blockers `B01–B13`, distinct printable bounds versus placed artwork bounds, true source DPI alongside `300 DPI` output mapping, face orientations pending `B07`, white-mask polarity/semi-alpha counts pending `B06`, embedded Phase 4 preflight issues, and sorted non-manifest `files[]` with exact byte sizes and SHA-256 digests without circular self-hashing
- **AND** neither the ZIP filename, `manifest.json`, nor `readme.txt` contains PII, original uploaded filenames, bearer share links, upload URLs, prices, MOQ, delivery promises, or factory-ready claims such as `"Sẵn sàng in"` or `"Đạt chuẩn máy cắt"`

### Requirement: Programmatic ZIP self-verification gate and resource safety
Before enabling or initiating any pilot ZIP download or displaying a success state, the builder SHALL programmatically re-read and validate the generated ZIP archive bytes end to end, SHALL reject any archive failing structural, raster, SVG, manifest, or SHA-256 verification without downloading it, and SHALL release temporary canvas and object URL resources in `finally` blocks while keeping the user's draft intact.

#### Scenario: Generated ZIP passes full round-trip verification before download
- **GIVEN** an eligible design in `/builder/keychain?pilot=1`
- **WHEN** the operator triggers pilot ZIP generation
- **THEN** the builder lazy-loads the zero-dependency pilot export codec, constructs the deterministic ZIP archive, re-parses the final ZIP bytes from EOCD through Central Directory and Local File Headers, and verifies exact sorted entry membership, zero duplicates, zero empty files, zero path traversal, valid CRC-32 per entry, valid PNG signature/`IHDR`/`pHYs` dimensions for `print/*.png` and `1600×1080` for `preview/proof.png`, valid sanitized millimeter `cut/cutline.svg`, valid `manifest.json` statuses/`B01–B13`/forbidden-claim checks, and recomputed SHA-256 matching every `manifest.files[]` entry
- **AND** only after all checks pass does the UI allow/initiate local download and display verified package metadata

#### Scenario: Verification, memory, or codec failure aborts download and preserves draft safely
- **GIVEN** pilot ZIP generation encounters a self-verification mismatch, oversized canvas limit, decode error, or archive corruption
- **WHEN** the failure is caught
- **THEN** zero ZIP download is initiated, no optimistic success message is shown, all offscreen canvases and temporary object URLs are released, the active design draft and any loaded snapshot remain intact, and an actionable Vietnamese error with retry is presented

### Requirement: Frozen-revision snapshot, cancellation safety, and A/B variant synchronization for pilot export
The pilot export workflow SHALL freeze an immutable revision snapshot when generation begins, SHALL guard every asynchronous boundary and the final download against stale `(requestId, designRevision, geometryRevision, activeVariantId)` state, and SHALL cancel in-flight generation cleanly upon user cancellation, dialog close, design edits, or A/B variant switches without mixing artwork and geometry across revisions or variants.

#### Scenario: Switching A/B variants, editing, or cancelling aborts stale pilot generation cleanly
- **GIVEN** an operator starts pilot ZIP generation on `Phương án A` (or revision `N`) in `/builder/keychain?pilot=1`
- **WHEN** the operator clicks `"Hủy"`, closes the dialog, switches to `Phương án B`, deletes a variant, or edits design settings before generation completes
- **THEN** the in-flight job is cancelled immediately, temporary resources are released, stale artifacts are discarded without initiating a download or showing a success message for the newer state, and no archive can combine artwork from one revision or variant with cutline geometry or metadata from another

### Requirement: Fail-closed B01–B13 workshop rollout gate and variant proof-only fallback
The builder SHALL evaluate production rollout readiness fail-closed against a structured `B01–B13` evidence contract and profile approval state, SHALL keep the shipped draft profile locked at `unapproved-draft` (`0/13` verified) without fabricated workshop evidence, SHALL block public production export if any requirement is unmet regardless of env mode, and SHALL downgrade unapproved or demo variants to proof-only.

#### Scenario: Missing, placeholder, or unapproved B01–B13 evidence fails closed regardless of env mode
- **GIVEN** the default shipped draft rollout profile (`approval: "unapproved-draft"`, `0/13` verified `B01–B13` blockers) or any profile missing even one `B01–B13` record, duplicating a blocker ID, containing incomplete/placeholder/PII/public-URL evidence fields, or carrying non-empty `unresolvedBlockers`
- **WHEN** rollout readiness is evaluated under any environment mode—including a misconfigured `"approved-profile"` or an unknown/malformed mode value
- **THEN** the rollout gate fails closed (`productionExportAllowed: false`), reports the exact blocking `B01–B13` identifiers and locked state, and prevents any production export controls from appearing on default customer routes
- **AND** no shipped runtime file or profile promotes `unapproved-draft` to `approved` or fabricates workshop caliper measurements, RIP/laser software versions, or operator/owner signatures

#### Scenario: Only a completely verified approved profile enables approved-variant production export while downgrading unapproved variants
- **GIVEN** an isolated test-only approved profile fixture containing `approval: "approved"`, zero `unresolvedBlockers`, and all `13/13` `B01–B13` blockers marked `verified` with valid non-placeholder, non-PII physical evidence records under `"approved-profile"` mode
- **WHEN** rollout and variant eligibility are evaluated for a configuration inside `approvedVariants` versus a configuration outside `approvedVariants` or referencing an `unapproved-demo` catalog entry
- **THEN** only the approved configuration passes variant rollout eligibility while every unapproved or demo variant automatically downgrades to `proof-only` without blocking customer preview, showcase PNG, or dual-face customer proof flows

### Requirement: Single-variable reversible rollout feature flag and one-step kill-switch
The builder SHALL control rollout visibility via `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` (`"off"`, `"internal-pilot"`, `"approved-profile"`), SHALL fail closed to `"off"` on unknown values, SHALL default to `"internal-pilot"` when unset while keeping default customer routes clean, SHALL enforce `"off"` as a one-step kill-switch hiding `?pilot=1`, and SHALL never allow any flag or query parameter to bypass the `B01–B13` gate.

#### Scenario: Setting the rollout switch to `"off"` acts as a one-step kill-switch without breaking customer flows
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` is set to `"off"` (or an unrecognized value)
- **WHEN** a user opens `/builder/keychain`, `/builder/keychain?design=<id>`, or `/builder/keychain?pilot=1`
- **THEN** all pilot and production export badges, cards, rollout status blocks, and dialogs are hidden and zero `pilot/*` chunks are loaded
- **AND** existing 2D/3D preview, six showcase PNG exports, dual-face customer proof, `?design=<id>` hydration, `?legacy3d=1`, A/B comparison, analytics contracts, and `inut-lighters-cart` remain completely intact

#### Scenario: Unset or `"internal-pilot"` keeps default customer routes clean while gating `?pilot=1` safely
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` is unset or `"internal-pilot"`
- **WHEN** a guest opens default `/builder/keychain` or `/builder/keychain?design=<id>` versus an internal operator opening `/builder/keychain?pilot=1`
- **THEN** default customer routes render zero pilot or rollout UI and load zero initial `pilot/*` bundle bytes
- **AND** `/builder/keychain?pilot=1` remains strictly `INTERNAL_DRAFT_ONLY` (`unapproved-draft`) with zero uploads, zero CMS writes, zero new analytics events, and zero bypass of the `B01–B13` gate

### Requirement: Internal-only progressive-disclosure rollout gate status
When `?pilot=1` is permitted by the rollout switch, the builder SHALL disclose the current fail-closed rollout state and `B01–B13` physical sign-off progress via compact two-tier progressive disclosure inside the internal inspection and pilot export surfaces while preserving mobile Bottom Sheet height (`<= 48vh`), `>= 44×44` CSS px primary touch targets, zero horizontal overflow, zero dialog `<canvas>` elements, WCAG AA `>= 4.5:1` contrast, and strict prohibition of factory-ready claims.

#### Scenario: Internal `?pilot=1` surfaces compact rollout progress without crowding mobile or desktop layouts
- **GIVEN** an internal operator opens `/builder/keychain?pilot=1` on desktop (`1440×900`, `1024×768`), tablet (`768×1024`), or mobile (`390×844`, `360×800`) across Dark, Neutral, and Light stage backdrops
- **WHEN** the operator opens `"Kỹ thuật (nháp)"` and then opens and toggles the rollout-status details inside the pilot export dialog
- **THEN** the technical inspection pilot card displays a concise single-line rollout status (`0/13 B01–B13` pending physical factory sign-off and active mode) without exceeding the mobile `<= 48vh` Bottom Sheet budget or causing horizontal overflow
- **AND** the pilot export dialog displays a fail-closed gate status summary with a collapsed-by-default accessible toggle (`aria-expanded`, `>= 44×44` CSS px target, natural casing) listing the four `B01–B13` blocker groups, zero `<canvas>` elements, WCAG AA `>= 4.5:1` contrast, and zero `"Sẵn sàng in"` or `"Đạt chuẩn máy cắt"` wording

### Requirement: Backward-compatible rollout metadata and hardened pilot archive integrity
The pilot ZIP package SHALL keep `manifest.json` at `schemaVersion: 1` with additive `rolloutGate` metadata verified consistently, SHALL describe `print/white-mask.png` per active white-mask mode in `readme.txt`, SHALL compute `artwork-alpha` `coveragePercent` over the cut-silhouette-minus-hole denominator without altering mask pixels, and SHALL reject duplicate `manifest.files[].path` entries during self-verification.

#### Scenario: Pilot package self-verification enforces rollout consistency, mode-accurate readme wording, silhouette coverage denominator, and unique manifest paths
- **GIVEN** an eligible design exported through `/builder/keychain?pilot=1` across `artwork-alpha` modes and `backMode: "white"` (`solid-fill-backing-draft`), as well as a tampered archive containing duplicate `manifest.files[].path` entries
- **WHEN** the pilot package is generated and verified by programmatic ZIP self-verification
- **THEN** `manifest.json` remains `schemaVersion: 1` with additive `rolloutGate` metadata matching `productionExportAllowed: false` while unapproved, `readme.txt` describes `print/white-mask.png` as solid-fill backing minus the `Ø4 mm` hole when `backMode` is `"white"` (rather than alpha threshold `16`), and `artwork-alpha` `coveragePercent` uses the cut-silhouette-minus-hole denominator matching Phase 4 `whiteMask` analysis with unchanged output PNG mask pixels
- **AND** self-verification fails deterministically if a hand-crafted or tampered ZIP duplicates any `listed.path` inside `manifest.files[]` or declares `rolloutGate.productionExportAllowed: true` alongside an unapproved draft status

### Requirement: Repeatable physical factory sign-off runbook and gitignored synthetic test-pack
The repository SHALL provide a structured workshop physical sign-off runbook covering every `B01–B13` blocker, explicit `PENDING` physical mobile device verification (`iOS Safari`, `Android Chrome`), and one-step kill-switch/rollback procedures, paired with a repeatable script generating five self-verified synthetic INUT workshop test-pack ZIP archives strictly under gitignored `test-results/` so the milestone terminates honestly at `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`.

#### Scenario: Generating the workshop test-pack produces five verified archives strictly under gitignored `test-results/`
- **GIVEN** an operator or engineer runs the workshop test-pack generator script and reviews the sign-off runbook
- **WHEN** generation completes
- **THEN** five deterministic synthetic INUT pilot ZIP archives (die-cut alpha+white+semi-alpha, non-zero `viewBox` fixed frame with asymmetric custom back, white-backing mode, mirror-front mode, and Variant B A/B comparison) plus a summary checklist are written strictly under gitignored `test-results/` (never `public/` or tracked git paths) and all five pass programmatic ZIP self-verification
- **AND** the runbook and project handoff state record `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF` with explicit `pendingPhysicalBlockers` (`B01–B13`) and `pendingPhysicalDevices` (`iOS Safari`, `Android Chrome`) without claiming completed factory sign-off or opening public production export

### Requirement: Even clearance around the complete front artwork
A valid die-cut SHALL enclose all protected front artwork in a single smooth, closed, non-self-intersecting outer cut. At every ordinary body point the shortest distance to the oriented artwork SHALL be the selected border within ±0.10 mm. Only the lug and neck, necessary bridges and narrow gaps may widen locally. No exception permits cutting into artwork or dropping a component.

#### Scenario: Smooth asymmetric artwork retains a continuous border
- **GIVEN** transparent artwork with opaque white edging, curved shoulders, a broad concavity and asymmetric transparent margins at 3–10 cm
- **WHEN** the guest selects a 2.0 mm border
- **THEN** the body clearance is 1.90–2.10 mm from the outer white edge, including between curve joins, and every exposed ordinary artwork edge has a corresponding cut within this band
- **AND** the final path preserves the broad concavity and intended straight edges without stair steps, unintended flats on arcs, spikes, ripples or a kink at closure
- **AND** the longest finished dimension including the lug is within 0.10 mm of the selected size

#### Scenario: Small fragments survive while broad gaps remain open
- **WHEN** thin strokes, detached accents, interior transparency and a wide notch occur in one design
- **THEN** nearby fragments that can be joined locally form one continuous piece, interior transparency creates no additional cuts, and the wide notch remains open
- **AND** the short joins relax only the upper distance limit and never reduce clearance below the lower limit

#### Scenario: No valid single outline can be built
- **WHEN** the artwork is empty, remains disconnected, or the final cut cannot meet clearance, size, hole or continuity requirements
- **THEN** the builder explains the issue in Vietnamese and offers a relevant remedy such as adjusting border, size or artwork or choosing a fixed frame
- **AND** it preserves the draft and controls without presenting a partial, stale or invalid cut as ready for preview or export

### Requirement: Draft attachment and shared output geometry
The builder SHALL integrate a nominal Ø8 mm draft lug with a smooth neck at the top, one Ø4 mm hole and at least 0.50 mm between the hole edge and front artwork. All consumers SHALL use the same physical contour and placement.

#### Scenario: A small design with a thin border still clears the hole
- **WHEN** a guest selects 3 cm and 0.5 mm for a valid design with artwork near the top center
- **THEN** the lug remains attached, its exposed circular wall is nominally 2 mm thick, the hole remains entirely inside it, and neither the hole nor the neck clips the artwork

#### Scenario: Preview, proof and internal cutline agree
- **WHEN** the same valid design is rendered in 2D, 3D, showcase, dual-face proof and an eligible internal pilot package
- **THEN** the contour, artwork and hole share the same physical registration after accounting for view direction, without duplicated holes or displaced hardware
- **AND** the pilot SVG has one closed millimeter outer path and one separate Ø4 mm circle, still within the clearance and size tolerances after serialization
- **AND** the draft revision identifies the changed geometry, with workshop approval pending and B01–B13 fail-closed

### Requirement: Millimeter border with disclosed legacy adjustments
Die-cut controls SHALL default to 2.0 mm with 0.5 mm steps from 0.5 mm through the size-dependent maximum of at most 6.0 mm. The builder SHALL preserve v1 share compatibility and display effective values consistently.

#### Scenario: Changing size or entering die-cut mode
- **WHEN** the chosen border exceeds the available range or the front already has independent pan or zoom
- **THEN** the builder visibly explains any adjustment, fits the whole oriented front and shows the same effective millimeters in controls, inspection and proof
- **AND** fixed-frame border controls retain their pixel behavior

#### Scenario: A saved v1 design has a legacy value
- **WHEN** the guest opens an existing design with a border below 0.5 mm, above the current maximum, or between steps
- **THEN** the guest sees the old and adjusted values for any change, including a raised minimum of 0.5 mm, and an explanation of any restored front alignment
- **AND** the previous snapshot remains intact, an adjusted draft cannot reuse a mismatched saved link, and valid unchanged configurations retain normal snapshot reuse

### Requirement: Original transparent artwork as the tracing source
The builder SHALL retain an already transparent front PNG for both tracing and display with its original aspect ratio, exterior padding and white artwork intact.

#### Scenario: Transparent and opaque sources take the appropriate path
- **WHEN** a guest enters die-cut with a transparent PNG from a local selection or a saved original
- **THEN** the builder avoids lossy re-encoding, unexpected activation of “Dùng ảnh đã tách” and uploads during editing
- **AND** explicit processed-source choices remain respected and opaque solid black or white backgrounds retain local removal

### Requirement: Revision-safe local recovery
The builder SHALL keep unconfirmed recovery edits local and isolated from committed designs, comparison and exported assets.

#### Scenario: A superseded editor finishes late
- **WHEN** a pending edit is cancelled, the source or variant changes, or the session resets before work finishes
- **THEN** no late result, message or success event alters the current design, and any unused temporary media is released
- **AND** export stays unavailable while editing and resumes only when the current committed revision passes the applicable checks

### Requirement: Non-destructive Smart Crop recovery for disconnected die-cut artwork
When die-cut contour generation fails because foreground regions are too far apart (`residual gap > 1.0 mm`), the builder SHALL keep the original image visible, report `"Có chi tiết nằm xa hình chính"`, offer an in-place `"Chọn vùng cắt"` editor (plus `"Dùng khung có sẵn"` escape hatch), suggest a padded crop rectangle only when a single dominant cluster clearly leads, preview the resulting single contour live before confirmation, and preserve the uncropped original locally for Undo.

#### Scenario: Dominant artwork with distant captions or page numbers recovers cleanly without losing attached details
- **GIVEN** a guest uploads a transparent PNG whose main artwork accounts for `>= 75%` of foreground pixels and `>= 5×` the next cluster while stray text or page numbers sit far away (such as order-sheet exports)
- **WHEN** die-cut fails with disconnected components and the guest clicks `"Chọn vùng cắt"`
- **THEN** the builder displays the full original canvas on a high-contrast backdrop, dims pixels outside the suggested box, keeps the entire main artwork (including adjacent detached accessories within grouping margin) inside the box, and previews the single closed die-cut contour live
- **AND** clicking `"Dùng vùng này"` produces one approved cropped local PNG used consistently across 2D, 3D, showcase PNG, dual-face proof, and eligible internal pilot package while preserving the uncropped original for Undo

#### Scenario: Comparable multi-subject artwork refuses to auto-exclude and keeps user in control
- **GIVEN** a transparent PNG containing two separated subjects of comparable size (`< 75%` dominance or `< 5×` ratio)
- **WHEN** the guest opens `"Chọn vùng cắt"`
- **THEN** the builder initializes the crop box to the full artwork bounds without auto-excluding either subject and prompts the guest to adjust the box manually or choose `"Dùng khung có sẵn"`

#### Scenario: Still-disconnected crop or blank transparent image fails safely without losing edits
- **GIVEN** a guest adjusts a crop box that still contains disconnected fragments beyond the bridge limit, or selects a blank portion of the source
- **WHEN** the live preview evaluates the selection
- **THEN** the editor remains open, highlights the remaining separated piece(s) or reports the empty image clearly, prevents confirming an invalid cut as ready, and preserves `"Dùng khung có sẵn"` and `"Huỷ"` without altering previously valid artwork

#### Scenario: Cropping in one A/B variant never mutates or revokes the other variant's source
- **GIVEN** `Phương án A` and `Phương án B` share the same original transparent PNG
- **WHEN** the guest crops `Phương án B` and confirms `"Dùng vùng này"`
- **THEN** `Phương án B` uses its new cropped local blob URL while `Phương án A` keeps its original uncropped artwork and valid preview intact, with zero media uploads during editing

#### Scenario: Suggestion and final geometry disagree
- **WHEN** the guest moves or zooms the crop, changes orientation, or a faint detail survives only in the final mask
- **THEN** confirmation stays unavailable until the latest actual crop passes the normal tracing pipeline at the effective size, border and orientation
- **AND** a failed result preserves the selection for adjustment, while a completely empty source offers image replacement

#### Scenario: Re-crop, Undo and frame fallback preserve the intended source
- **WHEN** the guest re-crops, cancels, switches to a frame or undoes a confirmed crop after an export
- **THEN** re-cropping uses the uncropped effective source, cancel leaves the committed face intact, the frame can keep all details and Undo restores the pre-crop face in the live variant
- **AND** the retained source survives cloning and deleting the other variant, and unreachable temporary URLs are released

#### Scenario: Only approved front pixels enter the saved design
- **WHEN** the guest exports a crop and reopens the saved link
- **THEN** the snapshot uses the approved cropped front without the prior sheet, stale asset references or crop history
- **AND** rotation and flip apply once, rear reflection and custom-back alignment remain correct, and all outputs use the same current contour and hole placement

### Requirement: Uniform solid-color edge-connected background removal with interactive recovery
For opaque images with a uniform perimeter background color, the builder SHALL sample color and uniformity from the image edge, remove only edge-connected pixels (preserving enclosed artwork colors), offer an in-place interactive preview with seed sampling, `"Độ nhạy"` slider, and frame fallback before committing, and preserve the original image for Undo.

#### Scenario: Opaque graphic with thick outline on solid yellow background preserves interior details
- **GIVEN** a guest uploads an uniform-background opaque JPEG or WebP artwork featuring a dark outer outline, interior yellow halo, and yellow flower details on a uniform solid yellow background
- **WHEN** the guest runs `"Tách nền"` and inspects the preview before confirming `"Dùng ảnh này"`
- **THEN** the edge-connected flood fill removes the outer yellow background while stopping at the outer stroke, keeping the interior yellow halo, flower details, and dark outline intact
- **AND** committing produces a lossless PNG local `processedUrl` with a verified single die-cut contour for this fixture while retaining the untouched original image for `"Dùng ảnh gốc"` / Undo with zero external AI fetches or server uploads

#### Scenario: Already-transparent PNGs and classic black/white solid backgrounds remain protected
- **GIVEN** a guest uploads an already-transparent PNG or an opaque artwork on a uniform black or white background
- **WHEN** background analysis runs
- **THEN** already-transparent PNGs pass through untouched (`preserve-original`) with original padding and white ink intact
- **AND** solid black and white backgrounds continue to isolate cleanly via edge-connected flood fill

#### Scenario: Uncertain or complex background warns honestly without corrupting artwork
- **GIVEN** a guest uploads a photographic or complex-gradient image with low edge uniformity, or adjusts `"Độ nhạy"` so `< 2%` or `> 96%` of pixels are removed
- **WHEN** the preview updates
- **THEN** the builder warns clearly instead of silently committing an empty or eroded image, keeps manual color-seed sampling and `"Độ nhạy"` available, and provides a one-click escape to `"Giữ nền trong khung"`

#### Scenario: An eyedropper tap does not create an interior flood source
- **WHEN** the guest samples a yellow detail fully enclosed by a dark stroke
- **THEN** the fill begins only from matching perimeter pixels and preserves every enclosed matching detail

#### Scenario: Confirm, cancel, restore and retry are reversible
- **WHEN** a new opaque die-cut front is analyzed or the guest changes the seed or sensitivity
- **THEN** the committed face stays unchanged until confirmation, the latest final pixels determine removal coverage and empty or unchanged output cannot be applied
- **AND** cancel retains the prior face, frame fallback keeps the original background, and restoring the original after confirmation does not automatically remove its background again
- **AND** an explicit processed choice on a saved design stays active without another automatic removal

#### Scenario: A cutout still contains separated details
- **WHEN** the guest approves a nonempty cutout with disconnected details and then uses crop recovery
- **THEN** the builder keeps the cutout visible, prevents export as a valid die-cut until geometry passes and offers crop or frame
- **AND** Undo after cropping restores the cutout, the original remains recoverable in session and changes stay isolated to the active variant

#### Scenario: Export contains only assets required for the current choice
- **WHEN** the guest exports the processed front, restores the original or exports a later crop
- **THEN** an active processed face retains both original and processed references, an unused local cutout is omitted and a confirmed crop replaces the front without its earlier sheet or intermediate media
