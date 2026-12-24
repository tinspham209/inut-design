# keychain-preview-experience Specification

## Purpose

Defines the guest-first artwork-to-PNG preview experience on `/builder/keychain`, ensuring first-time mobile artists and desktop sales users can try or upload artwork, understand faces and export behavior, recover from errors, and export accurate showcase PNGs and shareable links without requiring WebGL, accounts, or production profiles.

## Requirements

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
- **GIVEN** a design using an unmapped ring (`ring-02`, `ring-05`, `ring-06`, `ring-08`, `ring-09`, or `ring-10`)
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
The builder SHALL separate stage viewing controls from printed artwork alignment controls into distinct labeled accessible groups, state clearly which artwork face alignment actions affect, support keyboard and reduced-motion operation, and maintain ≥44×44 CSS px primary touch targets on mobile without crowding the 60vh preview or causing overflow.

#### Scenario: Model viewing and artwork alignment controls are clearly distinguished on desktop and mobile
- **GIVEN** a guest is viewing a design in 2D or 3D on desktop (1440×900, 1024×768) or mobile (390×844, 360×800)
- **WHEN** the guest inspects or operates the preview controls with touch, mouse, or keyboard
- **THEN** camera/view controls and printed artwork alignment controls appear in distinct labeled groups that identify whether edits target the front image or custom back image, and 3D guidance clarifies that dragging the canvas orbits the model rather than moving artwork
- **AND** primary interactive preview controls are keyboard operable with explicit pressed/current states, meet ≥44×44 CSS px touch targets on mobile without horizontal page overflow, and preserve the 60vh preview stage, ≤48vh Bottom Sheet, and absence of a fixed sticky footer

### Requirement: Physically accurate 3D rear-face orientation across all back modes with 2D and PNG invariance
When rendering the 3D keychain rear cap, the builder SHALL orient printed artwork physically for every supported back mode while preserving asymmetric silhouette alignment, eliminating dual-sided clear-acrylic cross-face bleed-through in enhanced 3D, and keeping 2D preview and all six showcase PNG variants unchanged.

#### Scenario: Custom back text reads forward in 3D while single-sided and mirrored modes stay silhouette-aligned
- **GIVEN** a design using an asymmetric frame or smooth die-cut silhouette tested across all five back modes (`through-acrylic`, `mirror-front`, `custom`, `white`, and opaque `material`)
- **WHEN** the guest views the rear face in 3D (in both enhanced PBR 3D and `?legacy3d=1` mode)
- **THEN** `custom` rear artwork (such as asymmetric text and directional arrows) reads forward with pan, rotation, and flip matching 2D expectations, `through-acrylic` and `mirror-front` display the single physical reverse orientation registered pixel-for-pixel with the front silhouette, and `white` and `material` render clean solid fills
- **AND** default 2D preview rendering and all six showcase PNG variants remain unchanged

#### Scenario: Enhanced 3D suppresses dual-sided clear-acrylic bleed-through while keeping borders transparent
- **GIVEN** a clear acrylic design configured in dual-sided `custom` or `mirror-front` mode versus single-sided `through-acrylic` mode
- **WHEN** the guest inspects both faces in enhanced 3D versus legacy `?legacy3d=1`
- **THEN** enhanced 3D renders dual-sided printed artwork cleanly opaque without opposite-face text bleeding through while preserving transparent clear-acrylic margins and the Ø4 mm hanging hole
- **AND** `through-acrylic` and `?legacy3d=1` retain their existing translucent cap behavior without affecting canonical configuration or snapshot compatibility
