# Spec Delta

## MODIFIED Requirements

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

### Requirement: Accessible preview-first A/B comparison layout across desktop and mobile
The builder SHALL keep A/B comparison creation inside `"Thêm"` when only one variant exists, surface a compact `[PA A | PA B]` switcher in the top builder bar once a second variant is created, keep controls free of overflow with `>= 44×44` CSS px mobile touch targets, and maintain WCAG AA `>= 4.5:1` contrast across Dark, Neutral, and Light stage backdrops.

#### Scenario: Mobile and desktop layouts preserve preview-first ergonomics with A/B controls active
- **GIVEN** a guest opens `"Thêm"` and creates `Phương án B` on desktop (`1366×768`) or mobile (`390×844`, `360×800`)
- **WHEN** the guest switches between `Phương án A` and `Phương án B`, opens or closes `"Đối chiếu A/B"`, or deletes a variant
- **THEN** the top bar shows the compact `[PA A | PA B]` switcher with Vietnamese labels, keyboard focus restoration, explicit `aria-pressed` states, zero horizontal overflow, `>= 44×44` CSS px mobile touch targets, and WCAG AA `>= 4.5:1` contrast across all three stage backdrops

### Requirement: Accessible preview-first customer proof entry across desktop and mobile
The builder SHALL expose `"Bản duyệt 2 mặt"` from the `"Tải bản xem trước"` chooser on both desktop and mobile while keeping primary mobile proof controls at `>= 44×44` CSS px touch targets with zero horizontal page overflow.

#### Scenario: Desktop and mobile layouts remain uncluttered and keyboard accessible with proof entry
- **GIVEN** a guest has a ready design on desktop (`1366×768`) or mobile (`390×844`, `360×800`)
- **WHEN** the guest clicks `"Tải bản xem trước"` and selects `"Tải bản duyệt 2 mặt"`
- **THEN** the existing local-only `CustomerProofDialog` opens with `>= 44×44` CSS px primary controls, readable contrast, and zero server uploads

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
