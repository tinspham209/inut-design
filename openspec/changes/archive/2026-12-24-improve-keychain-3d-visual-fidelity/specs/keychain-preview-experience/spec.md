# Spec Delta

## ADDED Requirements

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
