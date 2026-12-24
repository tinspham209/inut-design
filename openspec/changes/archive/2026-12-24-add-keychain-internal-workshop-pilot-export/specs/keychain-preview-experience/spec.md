## ADDED Requirements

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
