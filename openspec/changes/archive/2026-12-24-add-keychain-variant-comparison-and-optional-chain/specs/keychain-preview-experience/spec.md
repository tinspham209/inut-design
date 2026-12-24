# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
The builder SHALL place A/B variant controls outside the preview header and desktop panel order, keep controls minimal before comparison starts, enforce ≥44×44 CSS px touch targets with zero horizontal page overflow on mobile, maintain WCAG AA ≥4.5:1 contrast across all three stage backdrops, and preserve the 60vh mobile preview, ≤48vh Bottom Sheet, and absence of a fixed sticky footer.

#### Scenario: Mobile and desktop layouts preserve preview-first ergonomics with A/B controls active
- **GIVEN** a guest creates `Phương án B` on desktop (1440×900, 1024×768) or mobile (390×844, 360×800) across Dark, Neutral, or Light stage backdrops
- **WHEN** the guest switches between `Phương án A` and `Phương án B`, opens or closes `"Đối chiếu A/B"`, or deletes a variant using touch or keyboard
- **THEN** the desktop 5-panel sidebar order (`01` through `05`), mobile `60vh` preview stage, `<= 48vh` Bottom Sheet with focus restore, and absence of a fixed sticky footer remain intact with zero horizontal page overflow
- **AND** all primary A/B variant controls expose Vietnamese labels, explicit pressed/current states, keyboard focus restoration, ≥44×44 CSS px touch targets on mobile, and WCAG AA ≥4.5:1 contrast on every stage backdrop
