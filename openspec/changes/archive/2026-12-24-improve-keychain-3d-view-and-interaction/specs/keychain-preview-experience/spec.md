# Spec Delta

## ADDED Requirements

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
