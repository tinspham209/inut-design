# Spec Delta — keychain-preview-experience

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Accessible separation of model viewing and face-labeled artwork alignment
The builder SHALL separate stage viewing controls from printed artwork alignment controls into distinct labeled accessible groups, state clearly which artwork face alignment actions affect, support keyboard and reduced-motion operation, and maintain ≥44×44 CSS px primary touch targets on mobile without crowding the 60vh preview or causing overflow.

#### Scenario: Model viewing and artwork alignment controls are clearly distinguished on desktop and mobile
- **GIVEN** a guest is viewing a design in 2D or 3D on desktop (1440×900, 1024×768) or mobile (390×844, 360×800)
- **WHEN** the guest inspects or operates the preview controls with touch, mouse, or keyboard
- **THEN** camera/view controls and printed artwork alignment controls appear in distinct labeled groups that identify whether edits target the front image or custom back image, and 3D guidance clarifies that dragging the canvas orbits the model rather than moving artwork
- **AND** primary interactive preview controls are keyboard operable with explicit pressed/current states, meet ≥44×44 CSS px touch targets on mobile without horizontal page overflow, and preserve the 60vh preview stage, ≤48vh Bottom Sheet, and absence of a fixed sticky footer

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
