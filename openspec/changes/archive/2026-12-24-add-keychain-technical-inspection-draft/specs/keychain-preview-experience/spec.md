## ADDED Requirements

### Requirement: Versioned unapproved-draft workshop profile and truthful mm/DPI technical metrics
The builder SHALL evaluate technical inspection metrics against a static versioned workshop profile explicitly marked `unapproved-draft` outside `KeychainConfig` v1, CMS snapshots, and catalog approvals, SHALL report physical bounds and hardware-lug dimensions truthfully without altering existing geometry or claiming factory sign-off, and SHALL compute effective source DPI for active front and custom-back faces without uploading media.

#### Scenario: Technical inspection discloses unapproved-draft status and separates coordinate bounds honestly
- **GIVEN** a guest or operator opens technical inspection for a frame or die-cut design across any supported size (3–10 cm) and thickness (3–5 mm)
- **WHEN** technical measurements are displayed
- **THEN** the inspection view displays the profile revision and an explicit unapproved-draft status (`Bản kiểm tra nháp (chưa chốt chuẩn xưởng)`), never displays factory-ready claims such as `"Sẵn sàng in"` or `"Đạt chuẩn máy cắt"`, and preserves all existing die-cut and frame geometry unchanged
- **AND** it reports finished cut bounds including the integrated lug (`mm`, noting unresolved commercial convention B02), actual artwork printable bounds (`mm`), material thickness (`mm`), hole diameter (`Ø4 mm`) and current outer lug width honestly contrasted against the unresolved 8 mm SOP candidate (B04/B12), and truthful border metrics (`borderMm` for die-cut versus `cutBorderPx` scaling without fabricated mm conversion for frames)

#### Scenario: Effective source DPI reflects natural image pixels and active transforms without upsampling claims
- **GIVEN** a design with a high-resolution or low-resolution front image (and an optional custom back image when `backMode` is `"custom"` on clear acrylic)
- **WHEN** the user changes `sizeCm` or scales the artwork transform
- **THEN** the builder computes effective source DPI independently for each active face from its decoded natural pixel dimensions and actual rendered millimeter dimensions with zero server uploads, classifying `>= 250 DPI` as acceptable draft reference, `150–249 DPI` as warning, and `< 150 DPI` as draft error
- **AND** zooming artwork larger lowers the reported effective DPI accordingly while clearly stating that upsampling showcase exports does not improve source image resolution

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
- **GIVEN** designs exercising missing artwork, demo sample, pending or failed die-cut geometry, opaque artwork, low source DPI, lug clearance discrepancy, hole-to-artwork collision, dual-face orientation, or empty/semi-transparent white mask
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
The builder SHALL expose technical inspection behind a compact opt-in toggle (`"Kỹ thuật (nháp)"`) that defaults to OFF, SHALL preserve the desktop five-panel order and mobile preview-first ergonomics (`60vh` stage, `<= 48vh` Bottom Sheet with focus restore, no fixed sticky footer, `>= 44×44` CSS px touch targets, zero overflow), and SHALL maintain WCAG AA `>= 4.5:1` contrast with non-color-only cues across all three stage backdrops without obstructing the top ring axis.

#### Scenario: Desktop and mobile inspection UI and overlays remain legible and ergonomic across all three backdrops
- **GIVEN** a guest or operator opens `/builder/keychain` on desktop (`1440×900`, `1024×768`) or mobile (`390×844`, `360×800`) across Dark, Neutral, and Light stage backdrops
- **WHEN** the user opens and operates `"Kỹ thuật (nháp)"` via touch or keyboard, toggles inspection layers, inspects preflight items, and closes the mobile Bottom Sheet
- **THEN** desktop preserves panels `01` through `05` in order with a collapsible inspection area, mobile preserves the `60vh` preview, four-button customization launcher row, `<= 48vh` Bottom Sheet with focus restoration on close, absence of a fixed sticky footer, `>= 44×44` CSS px primary touch targets, and zero horizontal page overflow
- **AND** 2D technical overlays use high-contrast double-stroke rendering and dark legible stage chips (`>= 4.5:1` contrast across all three backdrops) placed clear of the top hanging hardware axis and accompanied by non-color-only labels, legends, or patterns
