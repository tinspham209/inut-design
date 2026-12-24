# Design

## Context

Phase 4 (`add-keychain-technical-inspection-draft`) introduces an opt-in, non-blocking **Technical Inspection Draft (`Kiểm tra kỹ thuật nháp`)** mode on `/builder/keychain` backed by a versioned `unapproved-draft` workshop profile. See `proposal.md` for motivation and `specs/keychain-preview-experience/spec.md` for observable requirements.

At `HEAD` (`34a5de0`), `/builder/keychain` already supports 2D/3D preview (`Preview2D`, lazy `Preview3D`), 3 shared stage backdrops (`Dark` / `Neutral` / `Light`), A/B session comparison (`VariantCompareBar`, `VariantCompareDialog`), 6 showcase PNG exports (`renderShowcasePng`), and local-only dual-face customer proof sheets (`renderCustomerProofPng`). All geometry uses `HOLE_DIAMETER_MM = 4`, `dieCut.ts` uses `earRadiusMm = 5` (nominal 10 mm ear before final normalization), and `frame-*.svg` views include integrated lugs whose outer width scales with `sizeCm` while `cutBorderPx` scales `printPath` via `printScale = 1 + (20 - borderPx) * 0.004`.

## Goals / Non-Goals

**Goals:**
- Provide one static, versioned pure TypeScript `KeychainWorkshopProfile` (`DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT`, `id: "inut-acrylic-standard-draft"`, `revision: "draft-v1"`, `approval: "unapproved-draft"`) completely decoupled from `KeychainConfig` v1, CMS snapshots, and `data/keychain/catalog.ts`.
- Compute deterministic, truthful physical coordinate metrics (`finishedBoundsMm`, `artworkBoundsMm`, `holeMetrics`, `borderMetrics`, `materialThicknessMm`) and effective source DPI (for both front and custom back faces, incorporating `transform.scale` and actual rendered placement) without changing any existing die-cut or frame geometry.
- Render 4 toggleable 2D inspection overlays (`cutPath`, `hole`, `whiteMask`, `orientation`) on a separate overlay `<canvas>` aligned pixel-for-pixel with `Preview2D` via a read-only pure layout helper extracted from `render2d.ts`, guaranteeing zero pixel change to showcase PNGs, customer proof PNGs, and 3D textures.
- Run a bounded (`<= 512 px`) offscreen Canvas 2D alpha analyzer to derive both the draft `whiteMask` preview/coverage summary and `HOLE_ART_COLLISION` detection in a single pass with zero WebGL dependency and zero new packages.
- Execute a pure, revision-bound preflight engine (`evaluateTechnicalPreflight`) with the 12 evidence-backed Phase 4 issue codes while keeping it 100% decoupled from `getExportBlocker` so customer flows are never blocked.
- Deliver progressive-disclosure desktop (collapsible panel) and mobile (`<= 48vh` Bottom Sheet with focus restore) inspection UX via a compact `"Kỹ thuật (nháp)"` toggle (off by default), preserving 5-panel desktop order (`01..05`), `60vh` mobile preview, `>= 44×44` CSS px touch targets, WCAG AA `>= 4.5:1` across all 3 backdrops, and A/B + revision async guards.

**Non-Goals:**
- No Phase 5 workshop export artifacts (ZIP, laser SVG, print-ready PNG, PSD, manifest).
- No geometry mutation (`earRadiusMm = 5` and `frame-*.svg` stay unchanged; no free-form hole dragging).
- No edits to Phase 3 customer proof files (`proofMetadata.ts`, `renderProof.ts`, `CustomerProofDialog.tsx`), `types.ts`, `requestFingerprint.ts`, `snapshotConfig.ts`, `api-client/keychain.ts`, `data/keychain/catalog.ts`, `utils/keychainAnalytics.ts`, `store/`, or `public/keychain/3d/*`.
- No new npm dependencies, no new analytics events, no background uploads, no extra WebGL `<Canvas>`, no pricing/MOQ/SKU claims, and no Cloudflare deployment.

## Decisions

### 1. Static Versioned Workshop Profile (`data/keychain/workshopProfiles.ts`)
- **Decision:** Define `KeychainWorkshopProfile` and `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT` in a pure TypeScript module `data/keychain/workshopProfiles.ts`:
  - `id: "inut-acrylic-standard-draft"`
  - `revision: "draft-v1"`
  - `approval: "unapproved-draft"`
  - `labelVi: "Bản kiểm tra nháp (chưa chốt chuẩn xưởng)"`
  - Source-attributed draft thresholds: `holeDiameterMm: 4`, `sopTargetOuterLugWidthMm: 8`, `minLigamentMm: 1.5`, `recommendedClearBorderMm: { min: 1.5, max: 2.0 }`, `supportedSizeRangeMm: { min: 30, max: 100 }`, `supportedThicknessMm: [3, 4, 5]`, `printTargetDpi: 300`, `warnSourceDpi: 250`, `errorSourceDpi: 150`, `silhouetteAlphaThreshold: 16`, `whiteMaskAlphaThreshold: 16`, `semiTransparentAlphaMax: 249`, `unresolvedBlockers: ["B01", ..., "B13"]`.
- **Rationale:** Deterministic, zero CMS migration risk, 100% testable in Node, and directly reusable by Phase 5 pilot export without touching `KeychainConfig` v1 or `catalog.ts`.
- **Alternative considered:** Storing profiles in Sanity CMS or embedding profile ID into `KeychainConfig` v1 — rejected to preserve canonical snapshot/fingerprint immutability and avoid premature CMS schema expansion.

### 2. Read-Only Shared 2D Layout Math & Pure Physical/DPI Calculators
- **Decision:**
  - Extract a read-only pure function `computeKeychain2dLayout(canvasWidth, canvasHeight, frame, config, ringMetrics?, options?)` inside `components/keychain-builder/render/render2d.ts` (returning `pxPerUnit`, `mmPerUnit`, `frameX`, `frameY`, `holeX`, `holeY`, `sceneTop`, `sceneUnits`, `ringWidth`, `ringScale`, `connectorLead`, `useClassicChain`). `renderKeychain2d` calls `computeKeychain2dLayout` with identical math so rendered pixels for 2D, 6 PNG showcase variants, Customer Proof, and 3D textures remain byte-for-byte identical.
  - Create `components/keychain-builder/inspection/dimensions.ts` with pure functions:
    - `computePhysicalDimensions(frame, config, profile)`: computes `finishedBoundsMm` (`widthMm`, `heightMm`, noting `sizeCm × 10 mm` longest axis includes integrated lug and B02 is pending), `artworkBoundsMm` (die-cut: `frame.artBoundsMm` scaled by `transform.scale`; frame: `printPath` bounds scaled by `printScale = 1 + (20 - borderPx) * 0.004` in mm), `holeMetrics` (`diameterMm: 4`, `centerMm`, estimated `outerLugWidthMm` and `ligamentMm` — for die-cut derived from `earRadiusMm = 5` normalized scale ~10 mm, for frame derived from top-lug geometry width at `sizeCm`, contrasted honestly against `sopTargetOuterLugWidthMm: 8`), `borderMetrics` (`kind: "die-cut-mm"` with actual `borderMm` vs `kind: "frame-scale-px"` with `cutBorderPx` and `printScale`, never claiming `20 px = 2 mm`), and `thicknessMm`.
    - `computeFaceImagePlacementMm(frame, config, naturalSize, faceRole)` & `computeEffectiveSourceDpi(frame, config, naturalSize, faceRole, profile)`: mirrors exact `render2d.ts` placement (`imageBoundsMm` for die-cut front, `fit` cover for die-cut custom back and frame faces, multiplied by `transform.scale`), yielding `drawnWidthMm`, `drawnHeightMm`, `dpiX`, `dpiY`, `effectiveDpi = Math.floor(Math.min(dpiX, dpiY))`, `limitingAxis`, and draft status (`"ok"` >= 250, `"warning"` 150–249, `"error"` < 150).
- **Rationale:** Guarantees single-source coordinate alignment between the 2D canvas, mm readouts, DPI math, and overlays without ever duplicating magic constants.

### 3. Bounded Offscreen Canvas 2D White-Mask & Hole-Collision Analyzer
- **Decision:** Create `components/keychain-builder/inspection/whiteMask.ts` with:
  - A pure buffer analyzer `analyzeAlphaBuffer(rgba, width, height, holePx, profile, options)` (fully unit-testable in Node with synthetic `Uint8ClampedArray` buffers covering `alpha = 0`, `128`, `255`, opaque `#ffffff` vs transparent empty pixels, and hole overlap).
  - A browser Canvas 2D runner `computeDraftWhiteMask(frame, config, image, side, profile, maxDim = 512)` that projects the active face onto a bounded offscreen 2D canvas (matching `render2d.ts` transforms, `cutPath`/`printPath` clips, and `backMode` mirror semantics):
    1. Samples pixels inside the `Ø4 mm` hole circle **before** punching the hole to detect `holeArtCollision` (`alpha >= profile.whiteMaskAlphaThreshold`) and `holeCollisionPixelRatio`.
    2. Applies `destination-out` for the `Ø4 mm` hole (and handles `backMode === "white"` solid print-area coverage minus hole, and `acrylicId !== "clear"` back `"material"` as zero-ink coverage).
    3. Produces a compact binary/alpha mask canvas (or `ImageData`) for overlay visualization plus structured metrics (`coveragePercent`, `opaquePixelCount`, `semiTransparentPixelCount`, `hasSemiTransparentPixels`, `isEmpty`, `modeNoteVi`).
- **Rationale:** One lightweight `< 15 ms` Canvas 2D pass solves both `R07` white-mask visualization and `HOLE_ART_COLLISION` preflight accurately with zero WebGL and zero external libraries.
- **Alternative considered:** Flood-filling `cutPath` for white mask — rejected because it violates R07 by obscuring intentional transparent regions in PNG artwork.

### 4. Pure Revision-Bound Preflight Engine (`components/keychain-builder/inspection/preflight.ts`)
- **Decision:** Implement `evaluateTechnicalPreflight(input)` returning `TechnicalPreflightReport`:
  - Top-level metadata: `profileId`, `profileRevision`, `approval: "unapproved-draft"`, `designRevision`, `geometryRevision`, `activeVariantId`, `activeView`, `status: "draft-errors" | "draft-warnings" | "draft-ok-unapproved"`, `counts: { error, warning, info }`, `issues: TechnicalPreflightIssue[]`.
  - Structured issue shape: `{ code, severity: "error" | "warning" | "info", targetFace?: "front" | "back" | "both", messageVi, remediationVi, actual?: string, threshold?: string, blockerRef?: string }`.
  - Exactly the 12 Phase 4 evidence-backed codes: `PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `DEMO_SAMPLE_ACTIVE`, `ART_MISSING`, `GEOMETRY_PENDING`, `CONTOUR_DEGENERATE`, `ART_OPAQUE_DIECUT`, `SOURCE_DPI_LOW`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `BACK_ORIENTATION_UNCONFIRMED`, `WHITE_MASK_EMPTY`.
  - **Hard isolation:** `evaluateTechnicalPreflight` is never imported or consulted by `getExportBlocker`, `ExportDialog`, `CustomerProofDialog`, or `useExportDesign`.

### 5. Isolated 2D Overlay Renderer & WCAG AA Contrast (`overlay2d.ts`, `TechnicalOverlayCanvas.tsx`)
- **Decision:**
  - Mount `<TechnicalOverlayCanvas>` inside `Preview2D`'s stage container (sharing the exact CSS transform `scale(${keychainZoom})` and `pointerEvents: "none"` so pan/drag gestures on the underlying artwork canvas remain untouched) **only when `technicalInspection.enabled` is true**.
  - Draw layers according to transient visibility flags `{ cutPath: true, hole: true, whiteMask: false, orientation: true }` (all inactive when inspection mode is off):
    - `cutPath`: double-stroke casing (solid dark/light contrasting halo + dashed high-visibility `#ff3b30` / `#ff6b00` stroke) tracing `frame.cutPath`.
    - `hole`: double-stroke `Ø4 mm` circle + crosshair at `(holeX, holeY)` + high-contrast callout pill away from the top ring axis.
    - `whiteMask`: semi-transparent cyan fill (`rgba(0, 209, 255, 0.34)`) composited with diagonal hatch strokes (non-color-only visual texture) strictly over covered white-mask pixels, clipped away from the `Ø4 mm` hole.
    - `orientation`: high-contrast dark chip (`rgba(16, 17, 22, 0.90)` bg, `#f4f5f8` text, `>= 12:1` across all 3 backdrops) positioned in the bottom-left/lower safe band (never on the top vertical hardware/ring axis, and offset safely above the `Ảnh mẫu cục bộ` badge across mobile `390×844`, tablet `768×1024`, and desktop `1440×900`).
  - Export color-contrast helper constants tested in unit tests to guarantee WCAG AA `>= 4.5:1` on `Dark (#17181e)`, `Neutral (#6e7380)`, and `Light (#eef1f5)`.

### 6. Progressive-Disclosure UI, A/B Sync & Async Guard (`useTechnicalInspection.ts`, `TechnicalInspectionPanel.tsx`)
- **Decision:**
  - Add a compact opt-in toggle button `"Kỹ thuật (nháp)"` (`aria-pressed`, `>= 44×44` CSS px on mobile) in `VariantCompareBar.tsx` (rendering the utility bar whenever the builder is loaded so technical inspection is reachable even before Variant B exists or before an image is selected).
  - Default state: `inspectionEnabled = false` (completely invisible to ordinary guests).
  - **Desktop (`>= 900px`):** When enabled, render a compact collapsible `TechnicalInspectionPanel` docked below the preview stage inside the left column (scrollable within a bounded max-height so the 2D stage stays dominant and the right-hand 5-panel sidebar `01..05` order and geometry remain 100% untouched).
  - **Mobile (`< 900px`):** Keep the `60vh` preview stage and 4-button launcher row (`Ảnh · Dáng & móc · Mặt sau · Chất liệu`) intact; tapping `"Kỹ thuật (nháp)"` enables 2D overlays on the `60vh` stage and opens a MUI Bottom Sheet `<= 48vh` with a sticky `Đóng` button (`>= 44×44` px) and focus restoration back to the `"Kỹ thuật (nháp)"` button on close. Provide a clean button to turn off overlays or reopen the sheet without introducing any fixed sticky footer.
  - **3D awareness:** If the user enables inspection while `session.preview === "3d"`, keep the measurements, DPI, and preflight list fully visible and show a concise banner with a one-click `"Chuyển sang 2D để xem lớp kỹ thuật"` button (`dispatch({ type: "set-preview", preview: "2d" })`).
  - **Async & A/B guard (`useTechnicalInspection.ts`):** Capture `{ requestId, designRevision: session.revisions.config, geometryRevision: session.revisions.geometry, activeVariantId, activeView }` before loading decoded images or running offscreen `computeDraftWhiteMask`. Any mismatch on resolution discards the stale result immediately. Keep `inspectionEnabled` open across `A ↔ B` switches and display the active variant badge (`Phương án A` / `Phương án B`) inside the panel header.

## Risks / Trade-offs

- **Canvas layout drift between `render2d.ts` and `TechnicalOverlayCanvas.tsx`** → Mitigated by extracting one shared pure `computeKeychain2dLayout` function used by both `renderKeychain2d` and `overlay2d.ts`, plus unit + browser pixel-alignment assertions.
- **White-mask computation cost during rapid zoom/pan dragging** → Mitigated by capping analysis resolution at `<= 512 px`, running only when `inspectionEnabled === true`, debouncing/guarding with `requestId` + `designRevision`, and releasing temporary canvas backing buffers (`width = 0; height = 0`) immediately after sampling.
- **Stage badge collisions across viewports (`360×800`, `390×844`, `768×1024`, `1440×900`)** → Mitigated by keeping stage orientation chip out of the top hardware axis, using responsive bottom offsets tested explicitly against `isDemoSample` badge bounds (`gapPx >= 6`), and verifying all screenshots directly in Chromium.
- **Misinterpretation of draft diagnostics as factory approval** → Mitigated by pinning `"Bản kiểm tra nháp (chưa chốt chuẩn xưởng)"` in every header/report, always emitting `PROFILE_UNAPPROVED`, banning `"Sẵn sàng in"` / `"Đạt chuẩn máy cắt"` strings in unit tests, and keeping all customer actions non-blocked.

## Migration / Rollback Plan

- Purely additive frontend capability with zero schema, CMS, API, catalog, or asset changes.
- Rollback requires only reverting the scoped Phase 4 commit; existing `?design=<id>` links, 6 showcase PNGs, dual-face customer proof sheets, A/B comparison, and 3D preview continue operating without migration.
