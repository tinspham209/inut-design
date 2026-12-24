# Design

## Context

See `proposal.md` for motivation and approved Grill decisions (`Q1-A` through `Q7-A` in `test-results/keychain-loop/add-keychain-variant-comparison-and-optional-chain/grill-answers.md`).

Current baseline at `HEAD` (`261c83f`):
- `useKeychainState.ts` holds a single `KeychainSession` (`config`, `view`, `preview`, `revisions: { config, frontImage, backImage, geometry }`).
- `createLocalMediaStore()` in `image/deferredUpload.ts` stores `blob:` URLs in `Map<string, LocalMediaEntry>` with upload deduplication, but `revoke(url)` immediately calls `evictCachedSanityImage(url)` and `URL.revokeObjectURL(url)` without checking whether another variant still references `url`.
- `KeychainBuilder.tsx` coordinates `isDemoSample`, `frontAlphaKind`, `dieCutSource`, `useDieCutGeometry`, `useBackgroundRemoval`, `useExportDesign(session.revisions.config)`, `ExportDialog`, `Preview2D`, and `LazyPreview3D`. `SessionExportManager` already caches saved snapshots by canonical fingerprint `createKeychainRequestFingerprint(toSnapshotConfig(config))`.
- `Preview2D.tsx` and `Preview3D.tsx` share `.keychain-preview-header` (`44px` mobile / `34px` desktop, with mobile 20px scroll-fade + pinned `2D | 3D`) and `PreviewToolbar.tsx` (`>= 44×44px` mobile touch targets). Desktop renders a 2-column split with 5 ordered panels (`01 Ảnh mặt trước` → `05 Xuất file`); mobile renders a `60vh` preview card, 4-button Bottom Sheet launcher (`<= 48vh`, focus restore), and natural-flow Export card with zero fixed sticky footer.
- `Preview3D.tsx` renders `<Canvas frameloop="demand" dpr={[1, 1.5]} />` with `HardwareModel3D` (`ring-01/03/04` silver GLB, `ring-07` gold GLB, others falling back to `RingPlane`). Visual inspection of `public/keychain/rings/ring-06.png` confirms `ring-06` is a silver ball-chain with a top barrel clasp, currently unmapped (`null`). `Preview3D.tsx` line 467 also carries Phase 2A-I nitpick L4 (`bottom: isDemoSample ? { xs: 62, sm: 42 } : 8` vs demo badge `minHeight: { xs: 44, md: 24 }`).

## Goals / Non-Goals

**Goals:**
- Pure, unit-testable in-session A/B variant state and diff helpers (`variantComparison.ts`) supporting 1 or 2 variants (`"A"` and `"B"`), independent deep-cloned `KeychainConfig` + `isDemoSample` + `frontAlphaKind`, monotonic revision bumping on switch/delete, and reference-safe `blob:` URL release.
- Clean single-stage `A ↔ B` switching across 2D and 3D (strictly 1 WebGL `<Canvas>` at any time) plus a lightweight `"Đối chiếu A/B"` modal displaying side-by-side static 2D renders and concise Vietnamese configuration diffs.
- Strict active-variant-only export and snapshot persistence with zero changes to `KeychainConfig` v1, snapshot fingerprints, `?design=<id>` hydration, 6 showcase PNG variants, or `utils/keychainAnalytics.ts`.
- Pure, unit-testable static procedural 3D ball-chain geometry/layout helper for `ring-06` (`hardware3d.ts` + `BallChainModel3D.tsx`), using 3 Three.js draw calls (`InstancedMesh` beads + `InstancedMesh` wire links + `CapsuleGeometry` barrel clasp), `0 B` new binary assets, `0` idle rAF, full clearance across 18 frames × `3–10 cm` × `2–5 mm`, accurate camera framing, and instant `?legacy3d=1` rollback.
- Synchronize Phase 2A-I nitpick L4 (`sm: 42` → `md: 42`) in `Preview3D.tsx`.

**Non-Goals:**
- No dynamic physics/Verlet/pendulum/sway simulation for ball-chain (rejected per stop-criteria: risks mobile FPS drops, acrylic clipping at `90°`, and breaks `0` idle rAF `frameloop="demand"`).
- No multi-variant library (`> 2` variants), persistent browser/server draft library, multi-part batch/nesting (`L01`), customer 2-face proof sheet (Phase 3), technical preflight/production pack (Phase 4–6), catalog SKU approval changes (`approval: "unapproved-demo"` stays untouched), new npm dependencies, new analytics events, or Cloudflare deployment.

## Decisions

### Decision 1: Pure In-Session A/B Variant State & Reference-Safe Media Lifecycle (`VC01`, `VC02`)

Create a pure module `components/keychain-builder/image/variantComparison.ts` (zero DOM/React/Three.js side effects so Node unit tests verify every transition deterministically):

- **Data model (strictly session-only, outside `KeychainConfig`):**
  ```ts
  export type VariantSlotId = "A" | "B";

  export type KeychainVariantSlot = {
    id: VariantSlotId;
    config: KeychainConfig;
    isDemoSample: boolean;
    frontAlphaKind?: ImageAlphaKind;
  };

  export type VariantComparisonState = {
    activeId: VariantSlotId;
    slots: Record<"A", KeychainVariantSlot> & Partial<Record<"B", KeychainVariantSlot>>;
  };
  ```
- **Pure transitions:**
  - `cloneKeychainConfig(config)`: deep-clones `shape`, `front` (including `transform`, `image`, `processedImage`), `backCustom` (if defined), and `material` while preserving string URLs so shared `blob:` references are not copied or re-decoded.
  - `createVariantBFromActive(state)`: clones the active slot into slot `"B"` and switches `activeId` to `"B"`.
  - `switchActiveVariant(state, targetId)`: switches `activeId` only if `slots[targetId]` exists (returns unchanged reference if already active or missing).
  - `updateActiveVariant(state, updater)`: updates only `slots[activeId]`, never mutating the inactive slot.
  - `deleteVariant(state, targetId)`:
    - Allowed only when both `"A"` and `"B"` exist.
    - If deleting `"A"`, promotes `"B"`'s content cleanly into the surviving active slot (kept labeled `"A"` or surviving `"B"`? **Decision:** normalize surviving single slot to `"A"` when returning to single-variant mode so the UI returns cleanly to the default 1-variant state where `"So sánh A/B"` can create a fresh `"B"` again!). Wait — verify user mental model: if user has A (Clear) and B (White) and clicks "Xóa phương án A", the surviving design (White) remains intact and active, and the UI collapses cleanly back to single-variant mode (toast: `"Đã xóa Phương án A · Đang giữ Phương án B"`). That guarantees the user can immediately click `"+ So sánh B"` again without awkward orphaned `"B-only"` slot states!
  - `collectReferencedBlobUrls(state)`: collects all `blob:` URLs from `front.url`, `front.processedUrl`, `backCustom?.url`, `backCustom?.processedUrl` across **all** existing slots (`A` and `B`).
  - `getOrphanedBlobUrls(previousState, nextState)`: returns every `blob:` URL present in `previousState` that is **absent** from `nextState`.
- **Reference-safe `LocalMediaStore` integration (`deferredUpload.ts` + `KeychainBuilder.tsx`):**
  - Keep `createLocalMediaStore()` backward-compatible with all existing tests (`has`, `get`, `register`, `upload`, `revoke`, `clear`), and add a pure helper `revokeUnusedLocalUrls(store, candidateUrls, retainedUrls)` that revokes each candidate `blob:` URL **only if** `!retainedUrls.has(url)`.
  - In `KeychainBuilder.tsx`, every image replacement, face removal, background removal replacement, die-cut solid-background replacement, or variant deletion computes `retainedUrls` from all surviving slots (including the inactive variant) before revoking any `blob:` URL.
  - Full `reset` and `?design=<id>` hydration reset `VariantComparisonState` to single-slot `"A"`, cancel pending background removal/face selection revisions, and clear `mediaStore`.
- **Revision synchronization with `useKeychainState`, `useDieCutGeometry`, and `useExportDesign`:**
  - Keep `useKeychainState` owning the active `KeychainSession` (reusing its reducer and revision counters unchanged) while mirroring the inactive slot (and syncing active slot updates) via a dedicated `load`-like / `restore-variant` action that increments `revisions.config`, `revisions.frontImage`, `revisions.backImage`, and `revisions.geometry` whenever switching `A ↔ B` or deleting the active variant.
  - Consequence:
    1. `useExportDesign(session.revisions.config)` immediately cancels any in-flight stale export from A and clears `exportLink`/`exportError` when switching to B, while `SessionExportManager` keeps its `fingerprint -> { id, url }` cache so returning to A and re-exporting still reuses A's snapshot with zero duplicate uploads!
    2. `useDieCutGeometry` immediately recomputes or resolves die-cut geometry cleanly for the newly active variant's revision, preventing revision A's die-cut mask from ever rendering on variant B.
    3. `faceSelectionRevisions` increments and `cancelBackgroundRemoval("front" | "backCustom")` runs on variant switch so an in-flight background removal started on A can never overwrite B.

*Alternative considered:* Replacing `useKeychainState` with a completely new multi-variant store (e.g., Zustand). Rejected to avoid rewriting proven reducer/revision contracts, to reuse existing unit tests on `keychainReducer`, and to honor the "no new state library" invariant.

### Decision 2: Compact Variant A/B Strip & Side-by-Side 2D Comparison Modal (`VC01`, `VC02`, `VC04`)

- **Placement (protecting `.keychain-preview-header`, `60vh` mobile, and desktop 5-panel order):**
  - Render a dedicated compact `VariantCompareBar` component inside `KeychainBuilder.tsx` immediately above the preview `Paper` (or as the top non-header utility row inside the preview column, strictly **outside** `.keychain-preview-header` and strictly **outside** the desktop 5-panel sidebar `01..05`).
  - **1-variant state (default):**
    - When `!config.front.url` (empty stage): render nothing (zero vertical height impact on guest onboarding).
    - When artwork or demo sample is present: render a single compact action row (`height: { xs: 44, md: 32 }`) with a high-contrast button `"+ So sánh A/B"` (`aria-label="Tạo Phương án B để so sánh"`).
  - **2-variant state (`A` and `B` active):**
    - Single horizontal row (`flexWrap: "nowrap"`, `overflowX: "auto"` on narrow mobile with `0` page overflow):
      - `role="group" aria-label="Chọn phương án so sánh"`: buttons `Phương án A` and `Phương án B` (`aria-pressed={active}`, `>= 44×44 CSS px` on mobile, `30px` desktop).
      - Button `"Đối chiếu"` (`aria-label="Đối chiếu Phương án A và B"`, `>= 44×44 CSS px` on mobile) opening `VariantCompareDialog`.
      - Button `"Xóa A"` / `"Xóa B"` (`aria-label="Xóa phương án đang chọn"`, `>= 44×44 CSS px` on mobile) deleting the active variant while keeping the other intact.
    - Keep neutral dark surface `#191a20` / border `#2c2d34` with high-contrast text (`#ffffff` / `#ffbe8c`, WCAG AA `>= 4.5:1`) outside the variable-backdrop stage box so contrast never degrades across Dark / Neutral / Light backdrops.
- **Side-by-Side Comparison Modal (`VariantCompareDialog.tsx`):**
  - Renders static 2D previews of **both** `Phương án A` and `Phương án B` using the existing `renderShowcasePng` (at `1×` `full-keychain`, using the current `session.view` face, plus `loadFrameSvg` / die-cut geometry when needed — if a variant is in `die-cut` mode without cached geometry, compute or fall back gracefully with a clear Vietnamese status rather than crashing, and revoke all temporary `blob:` preview URLs on modal close!).
  - **Zero WebGL `<Canvas>` inside the modal:** strictly 2D `<img>` previews so GPU memory and WebGL context limits on mobile are untouched.
  - Displays a deterministic Vietnamese diff list computed by pure `describeVariantDifferences(variantA, variantB)` covering: `Dáng cắt` (khung / cắt theo ảnh), `Khoen móc` (`RINGS` label), `Chất liệu` (`ACRYLICS` label), `Độ dày` (`thicknessMm mm`), `Kích thước` (`sizeCm cm`), `Mặt sau` (`backMode` Vietnamese label), and `Ảnh / căn chỉnh` (when artwork URL or transforms differ). When A and B are still identical, displays `"Hai phương án đang giống nhau — hãy đổi khoen, chất liệu hoặc dáng cắt để đối chiếu."`.
  - Provides `"Chọn Phương án A"` and `"Chọn Phương án B"` actions (each `>= 44×44 px`) and restores keyboard focus cleanly to the `"Đối chiếu"` trigger button when closed.
- **Active-variant disclosure in `ExportDialog.tsx`:**
  - Add optional prop `activeVariantLabel?: string` (passed only when 2 variants exist, e.g. `"Phương án A"` or `"Phương án B"`).
  - Display a concise badge/line inside the summary header (`Đang xuất: Phương án B · Mặt trước`) without altering `ExportDialog`'s existing props, preview rendering, scope/scale controls, or manual link-copy fallback.

### Decision 3: Static Procedural 3D Ball-Chain for `ring-06` (`BC01`, `Q5-A`)

Inspecting `public/keychain/rings/ring-06.png` confirms `ring-06` is a silver ball-chain loop with a top barrel clasp. Reusing the instanced primitive architecture from MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`) without Verlet physics gives high visual fidelity at virtually zero runtime cost:

- **Hardware 3D Kind Mapping (`hardware3d.ts`):**
  - Add explicit visualization kind resolver:
    ```ts
    export type Hardware3dKind = "glb" | "ball-chain" | "sprite";
    export function getHardware3dKind(ringId: string): Hardware3dKind;
    ```
    - `"ring-01"`, `"ring-03"`, `"ring-04"` → `"glb"` (`"silver"`), `"ring-07"` → `"glb"` (`"gold"`).
    - `"ring-06"` → `"ball-chain"` (`"silver"`).
    - `"ring-02"`, `"ring-05"`, `"ring-08"`, `"ring-09"`, `"ring-10"` and unknown IDs → `"sprite"`.
  - Keep `getHardwareMetalForRing(ringId)` returning `"silver" | "gold" | null` cleanly (or document whether `ring-06` returns `"silver"` for metal preset while `getHardware3dKind("ring-06") === "ball-chain"` so `HardwareModel3D` never tries to fetch GLBs for `ring-06` and `RING_HARDWARE_MAPPING` stays cleanly aligned with tests). Specifically:
    - Update `RING_HARDWARE_MAPPING["ring-06"]` or introduce `RING_HARDWARE_3D_SPECS` so `getHardwareMetalForRing("ring-06") === "silver"` and `getHardware3dKind("ring-06") === "ball-chain"` — while `HardwareModel3D` branches cleanly on `kind`:
      - `"sprite"` → `<RingPlane />`
      - `"ball-chain"` → `<BallChainModel3D />` (zero GLB fetch!)
      - `"glb"` → existing 3-part GLB loader with `RingPlane` error fallback.
- **Pure Procedural Ball-Chain Geometry Math (`buildBallChainLayout` in `hardware3d.ts`):**
  - Real-world millimeter dimensions (never scaled by `sizeCm`):
    - Bead diameter: `2.4 mm` (`beadRadiusMm = 1.2 mm`, easily fits through the Ø`4 mm` acrylic hole where `holeRadiusMm = 2.0 mm`).
    - Bead pitch along loop curve: `3.3 mm` (matching `pocketling`'s `R = 0.12`, `PITCH = 0.33` proportion `2.75 × R` so connector wires remain clearly visible between metallic spheres).
    - Connector wire cylinder radius: `0.38 mm`.
    - Top barrel clasp (`CapsuleGeometry`): outer radius `1.65 mm` (Ø`3.3 mm`), length `7.2 mm`, oriented tangentially at the top apex of the loop (matching `ring-06.png`!).
  - **3D Loop Curve & Clearance Guarantee across `18` frames × `3–10 cm` × `2–5 mm`:**
    - Compute `totalAcrylicThicknessMm = thicknessMm + ACRYLIC_BEVEL_THICKNESS_MM * 2` (up to `5.5 mm` at `5 mm` thickness) and `lugTopWallMm` from `frame.hole.cy - frame.viewBox[1]` just like `buildHardwareAssemblyLayout`.
    - Construct a smooth closed 3D stadium/teardrop loop passing cleanly **through the Ø`4 mm` hole along the Z axis** at the bottom (`y = holeAnchor.y + holeBottomOffset`, curving smoothly from `-zClear` through `z = 0` inside the hole to `+zClear` where `zClear = totalAcrylicThicknessMm / 2 + beadRadiusMm + 0.6 mm` so NO bead or wire ever intersects the front/back acrylic faces or bevels at `90°` side angle!), then rising symmetrically up both sides (`±x` gently widening to loop half-width `~9.5–11 mm` while converging smoothly to `z = 0` above `lugTopWallMm + beadRadiusMm + 0.8 mm`) and closing into the horizontal barrel clasp at loop top (`loopHeightMm = Math.max(36, lugTopWallMm + 28)`).
    - Sample deterministic evenly-spaced arc-length positions along the closed curve (excluding the barrel clasp span at the top apex) to produce:
      - `beads: ReadonlyArray<{ positionMm: Vec3Tuple }>` (~26–32 beads)
      - `links: ReadonlyArray<{ midpointMm: Vec3Tuple; direction: Vec3Tuple; lengthMm: number }>` (connecting consecutive beads and into clasp ends)
      - `clasp: { positionMm: Vec3Tuple; direction: Vec3Tuple; lengthMm: number; radiusMm: number }`
      - `topYmm`: highest Y coordinate relative to `anchor.y` (clasp top) for exact camera framing!
  - **Camera Framing Integration (`getDefaultCameraDistance`):**
    - Extend `getDefaultCameraDistance(frame, sizeCm, thicknessMm = 3, fovDeg = 44, minDistanceMm = 165, ringId?: string)` (backward-compatible optional `ringId` parameter): when `ringId && getHardware3dKind(ringId) === "ball-chain"`, use `buildBallChainLayout(frame, sizeCm, { thicknessMm }).topYmm` to guarantee the entire ball-chain loop + barrel clasp fits comfortably inside the viewport across `3–10 cm` and `2–5 mm`. Pass `config.ringId` from `Preview3D.tsx`.
  - **Resource Ownership & Lifecycle (`BallChainModel3D.tsx`):**
    - Share or memoize unit `SphereGeometry(1.2, 16, 12)`, `CylinderGeometry(0.38, 0.38, 1, 8, 1, false)`, and `CapsuleGeometry(1.65, 3.9, 6, 16)` cleanly (disposed on unmount if instance-owned, or module-shared with `dispose={null}` matching `lessons-learned.md`!). Using instance-owned lightweight procedural geometries created inside `useMemo` and explicitly disposed in `useEffect` cleanup (plus instance-owned `MeshStandardMaterial` disposed on unmount) guarantees zero leaks across repeated mount/unmount cycles while `InstancedMesh` updates matrices once per layout change and calls `invalidate()` (`0` idle rAF!).
  - **Zero physics / Stop-criteria compliance:**
    - No `useFrame`, no `requestAnimationFrame`, no `DynamicDrawUsage`, no Verlet solver, no sway toggle. Static procedural instancing delivers immediate 3D realism for `ring-06` with `0` FPS cost while idle and `3` tiny draw calls during orbit.
  - **Provenance & Rollback:**
    - Update `docs/keychain-3d-asset-provenance.md` §2C & §5 to document `ring-06` procedural ball-chain visualization and cite MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`, Copyright © 2026 Kevin Ngo).
    - `public/keychain/3d/` remains untouched (exact 4 SHA-256 verified files, `1,714,670 B`).
    - `?legacy3d=1` and `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false` bypass `HardwareModel3D` entirely and render `<RingPlane />`, preserving 100% rollback compatibility.

### Decision 4: Phase 2A-I Nitpick L4 Carry-over (`Preview3D.tsx`)

Update line 467 in `components/keychain-builder/preview/Preview3D.tsx`:
- Change `bottom: isDemoSample ? { xs: 62, sm: 42 } : 8` → `bottom: isDemoSample ? { xs: 62, md: 42 } : 8` so the orbit-hint pill clears the `minHeight: { xs: 44, md: 24 }` demo badge across the full `600–899px` narrow tablet range.

## Risks / Trade-offs

- **[Risk] Shared `blob:` URL revoked prematurely when replacing or deleting Variant A while Variant B still uses it.** → Mitigation: Route every `blob:` revocation in `KeychainBuilder.tsx` through `revokeUnusedLocalUrls` checked against `collectReferencedBlobUrls(allRemainingVariants)` and verify with dedicated unit tests covering clone → edit A → delete A → render/upload B.
- **[Risk] Stale async `dieCut` or `removeBackground` or `exportDesign` completion from Variant A overwriting Variant B after a rapid `A ↔ B` switch.** → Mitigation: Bump `revisions` on variant switch, increment `faceSelectionRevisions`, call `cancelBackgroundRemoval("front" | "backCustom")`, and rely on `createRevisionExportGuard()` + `isLatestGeometryRevision` so every superseded async response is discarded.
- **[Risk] `"Đối chiếu A/B"` modal mounting heavy previews or leaking preview object URLs.** → Mitigation: Render static 2D `1×` PNG blobs via existing `renderShowcasePng` (zero WebGL canvas), guard async renders with cancellation tokens, and revoke every modal preview object URL in `useEffect` cleanup.
- **[Risk] Procedural ball-chain beads intersecting thick `5 mm` (+ `0.5 mm` bevel) acrylic or tall `10 cm` frame lugs at `90°` side view.** → Mitigation: Derive loop Z-clearance and Y-clearance analytically from `thicknessMm + 2 * ACRYLIC_BEVEL_THICKNESS_MM` and `lugTopWallMm`, enforce numeric clearance assertions in unit tests across all `18` frames × `[3, 5, 10] cm` × `[2, 3, 4, 5] mm`, and visually inspect `90°` side-angle Chromium screenshots at `5 mm` and `10 cm`.
- **[Risk] Variant A/B strip crowding mobile `360×800` or breaking desktop 5-panel assertions.** → Mitigation: Place `VariantCompareBar` cleanly outside `.keychain-preview-header` and outside the desktop 5-panel sidebar, hide when empty, enforce `>= 44×44 CSS px` buttons with `0` horizontal page overflow on `360×800` & `390×844`, and extend `scripts/test-keychain-browser.mjs` to assert layout invariants automatically.

## Migration Plan

- **Zero backend, CMS, or snapshot migration:** Canonical `KeychainConfig` v1, snapshot validation/fingerprinting, and `?design=<id>` links are completely unchanged.
- **Rollback strategy:**
  - `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false` or `?legacy3d=1` immediately reverts `ring-06` to 2D `RingPlane` with zero GLB/HDRI or procedural 3D dependency.
  - Reverting the PR cleanly restores single-variant UI with zero storage or data impact.
