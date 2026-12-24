# Design

## Context

See `proposal.md` for motivation and scope. At current HEAD (`f149999`), `/builder/keychain` defaults to 2D and lazily imports `Preview3D.tsx` (`ssr: false`) using `three@0.187.0`, `@react-three/fiber@9.8.2`, and `@react-three/drei@10.7.9`:

- `Preview3D.tsx` mounts `<Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [0, 0, 165], fov: 44 }}>` in **millimeter** world units (`1 unit = 1 mm`), lit only by `ambientLight` and `directionalLight`, with no environment map.
- `KeychainMesh.tsx` extrudes `#cut` with bevels (`0.25 mm`) and splits `ExtrudeGeometry` into 3 material groups (`material-0` back cap, `material-1` front cap, `material-2` extruded side + bevel), all using unlit `meshBasicMaterial` without geometry disposal on unmount.
- `render3dTexture.ts` builds 512 px `CanvasTexture` surfaces via `renderKeychain2d(..., { isTexture: true })` without assigning `SRGBColorSpace`.
- `RingPlane.tsx` renders flat 2D PNG planes (`ClassicConnector` for `ring-01`; `OtherRing` for `ring-02..10`). All `ring-01..10` in `data/keychain/catalog.ts` are `approval: "unapproved-demo"`, with `ring-01` as default.
- `cloudflare.config.ts` has `24/100` `runWorkerFirst` static bypass rules (no `!/keychain/*.glb` or `!/keychain/*.hdr` rules yet), enforced by `scripts/migration/check-asset-routing.mjs`.

## Goals / Non-Goals

**Goals:**
- Deliver realistic PBR metallic hardware and specular acrylic edges/highlights in 3D preview using self-hosted, lazy-loaded assets (~1.64 MiB raw total) and zero new npm dependencies.
- Keep printed front/back artwork colors faithful to the 2D preview via explicit `SRGBColorSpace` and `toneMapped={false}` on artwork faces.
- Compose 3D hardware from 3 separate web-LOD part GLBs (`jumpring`, `link`, `splitring`) with a single m → mm scale conversion, physically oriented hole attachment, alternating 90° link interlinking, and clean fallback to legacy 2D sprites.
- Enforce strict lifecycle hygiene (async race guards, isolated cloned materials, deterministic disposal, `frameloop="demand"`) and one-flag rollback (`NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED` + `?legacy3d=1`).

**Non-Goals:**
- Changing 2D preview (`Preview2D.tsx`), showcase PNG export (`renderPng.ts`), canonical config schema, snapshot hydration/fingerprinting, media uploads, or catalog IDs/approvals.
- Stage backdrops, camera preset buttons, or size reference rulers (Phase 2A-I).
- Pendulum physics or procedural ball chain for `ring-06` (Phase 2B).
- Customer 2-sided proof sheets (Phase 3), production mm SOP / 8 mm vs 10 mm lug changes / SVG/ZIP/PSD export (Phase 4–6), or AI/ONNX cutout upgrades.

## Decisions

### 1. Visualization-only adapter boundary

```text
Existing canonical KeychainConfig + FrameSvgData (unchanged)
  ├── Preview2D.tsx / renderPng.ts / useExportDesign.ts  (unchanged)
  └── Preview3D.tsx (lazy, ssr: false, frameloop="demand")
        ├── isEnhanced3dEnabled(env, query) ── false ──> Legacy KeychainMesh + RingPlane
        └── true ──>
              ├── Preview3DEnvironment (lazy HDRLoader + PMREMGenerator, scene.environment only)
              ├── KeychainMesh (sRGB unlit art caps + PBR side/bevel + subtle clearcoat shell)
              └── Hardware3DAdapter
                    ├── hardware3d.ts (pure m->mm transform, hole anchor, alternating link layout)
                    ├── Mapped rings (ring-01/03/04 silver, ring-07 gold) -> HardwareModel3D (3 part GLBs)
                    └── Unmapped rings or GLB load error -> legacy RingPlane sprite fallback
```

**Why:** Keeps all 3D visual upgrades isolated behind read-only display adapters with zero mutation of canonical config, geometry revisions, or export logic.
**Alternative considered:** Putting hardware metal/material fields into `KeychainConfig` or `catalog.ts` — rejected to protect snapshot immutability and avoid implying physical SKU approval.

### 2. Three separate part GLBs under `public/keychain/3d/` instead of monolithic assembly

Ship only:
- `public/keychain/3d/xbox360-splitring-web.glb` (`88,696 B`, Ø24.52 × 2.76 mm)
- `public/keychain/3d/xbox360-jumpring-web.glb` (`29,100 B`, 7.08 × 7.11 × 1.11 mm)
- `public/keychain/3d/xbox360-link-web.glb` (`24,044 B`, 3.44 × 6.64 × 0.84 mm)
- `public/keychain/3d/hotel_room_1k.hdr` (`1,572,830 B`, CC0-1.0, 1024×512 RGBE)

**Why (per owner decision A3):** Separate parts (`141,840 B` total, 15.7 KiB smaller than the monolithic assembly) allow configurable chain-link counts (e.g., 2–3 alternating links) and exact per-part pivots without un-baking node offsets from the assembly file, while still reusing a single cached `link` mesh geometry via cloning/instancing across multiple links. Never ship full-res GLBs or the assembly GLB alongside the 3 parts.
**Static routing:** Add `"!/keychain/*.glb"` and `"!/keychain/*.hdr"` to `cloudflare.config.ts` (`runWorkerFirst` increases from 24 to 26 rules, well under the 100-rule limit), verified by `scripts/migration/check-asset-routing.mjs`.
**Alternative considered:** Single `xbox360-hardware-assembly-web.glb` (1 request, less flexible link count) or placing GLBs under `public/models/` (splits keychain assets across two directories).

### 3. Single m → mm unit conversion, hole anchoring, and non-coplanar link interlinking

Create a pure module `components/keychain-builder/preview/hardware3d.ts` (directly unit-testable in Node without WebGL):
- **World hole anchor:** Compute `(holeX, holeY, 0)` from `frame.viewBox`, `frame.hole.{cx,cy}`, and `worldPerUnit = (sizeCm * 10) / Math.max(viewWidth, viewHeight)` — matching `KeychainMesh.tsx` and `RingPlane.tsx` exactly for both `frame` and smooth `die-cut` geometries.
- **Unit conversion:** Apply `GLTF_METERS_TO_MM = 1000` **once** on the hardware root group (`link` and `splitring` keep `[1, 1, 1]` scale independent of `sizeCm`, artwork bounds, or DPR). Validate expected part dimensions (~24.5 mm split ring, ~7.1 mm jump ring, ~6.6 mm link length).
- **Orientation & interlinking:**
  - Acrylic charm lies in XY with the Ø4 mm hole axis along Z and thickness `thicknessMm` (2–5 mm, plus `0.25 mm` bevel per face).
  - `jumpring`: centered at `(0, 0, 0)` in GLB (radius ~3.55 mm, inner ~2.45 mm, wire ~1.11 mm). Rotate **90° around Y** so it lies in the **YZ plane**, passing front-to-back through the Ø4 mm acrylic hole. Expand `jumpring` YZ loop diameter (with wire-width scale capped at `1.35`) only when required to clear thick slabs (`5 mm` + bevels) or tall lugs (`10 cm`), keeping `0.5 mm` clearance above the lug top and around both acrylic faces while keeping its inner bottom edge inside the Ø4 mm hole.
  - Chain `link` chain (configurable `linkCount`, default 2 or 3 links): alternate Y-rotations (`0°` in XY for `link[0]` hooking onto YZ `jumpring`, `90°` in YZ for `link[1]` hooking onto `link[0]`, etc.) with pure deterministic Y-spacing derived from link inner length (`~6.64 mm - 2 * 0.84 mm ≈ 4.96 mm` inner span, step `~4.6–4.8 mm`) so adjacent links visually interlock cleanly from front, side, and oblique views without coplanar z-overlap or gaps.
  - `splitring`: lies in XY facing ±Z (camera direction), positioned cleanly above the top link with inner coil overlap verified against `splitring` outer/inner radius (~12.26 mm outer, ~10.75 mm inner per GLB vertices / upstream SDF `R = 11.5, r = 0.75`).
  - **Adaptive camera framing (`getDefaultCameraDistance`):** Keep `z = 165 mm` for `sizeCm <= 5 cm` and pull back automatically when larger sizes (e.g., `10 cm`) plus the full 3D split ring exceed the vertical FOV (`44°`). Keep `<Canvas>` mounted with a `WebglContextGuard` component during `frame ↔ die-cut` transitions so R3F disposal never triggers a false `webglcontextlost` alert.

### 4. Ring mapping and PBR metal presets

Per owner decision A1, define an explicit read-only visualization table in `hardware3d.ts` (keeping `data/keychain/catalog.ts` unchanged):
- `ring-01` (default), `ring-03`, `ring-04` → `silver` (`MeshStandardMaterial`: `color: "#d4d6d9"`, `metalness: 1.0`, `roughness: 0.16`, `envMapIntensity: 1.15`, starting calibration values).
- `ring-07` → `gold` (`MeshStandardMaterial`: `color: "#d9b45b"`, `metalness: 1.0`, `roughness: 0.18`, `envMapIntensity: 1.15`, starting calibration values).
- `ring-02`, `ring-05`, `ring-06`, `ring-08`, `ring-09`, `ring-10` → `null` (falls through to existing 2D sprite `RingPlane`).
- **Discrepancy note:** Mapping `ring-01` gives first-time 3D users immediate 3D metallic hardware realism while keeping 2D preview and showcase PNGs on the existing `ring-01` carabiner/connector sprite. All rings remain `approval: "unapproved-demo"`.

### 5. HDRI lighting, tone mapping, and color-stable acrylic materials

- **HDRI loader (`Preview3DEnvironment.tsx`):** Use Three.js `HDRLoader` (or `RGBELoader` compatible in `three@0.187.0`) + `PMREMGenerator` directly in a `useEffect` (not Suspense-throwing external Drei preset) to fetch `/keychain/3d/hotel_room_1k.hdr` lazily on mount. Assign `scene.environment = envRT.texture` (leave `scene.background = null`), call `invalidate()` when ready so `frameloop="demand"` renders the lit frame immediately, and dispose both source texture and PMREM `WebGLRenderTarget` on unmount or abort. If loading fails, keep existing `ambientLight` + `directionalLight` (boosted fallback intensity so metallic parts do not turn black, or degrade hardware roughness slightly when `envReady === false`) without blocking 3D or 2D.
- **Color management & artwork stability (per owner decision A2):**
  - Update `render3dTexture.ts` to set `texture.colorSpace = SRGBColorSpace`.
  - Configure `<Canvas gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.0 }}>` (or `NeutralToneMapping` if ACES shifts highlights during calibration).
  - `KeychainMesh.tsx`:
    - `material-0` (back cap) and `material-1` (front cap): keep `meshBasicMaterial` with `toneMapped={false}` so printed artwork colors stay 100% faithful to 2D regardless of HDRI warmth or camera angle.
    - `material-2` (extruded side + bevel): upgrade to `meshPhysicalMaterial` (`roughness: 0.12`, `metalness: 0.0`, `clearcoat: 1.0`, `clearcoatRoughness: 0.08`, `ior: 1.49` for acrylic PMMA; `transparent: clearAcrylic`, calibrated `opacity` ~`0.42–0.5` for clear acrylic edge glint and `1.0` for opaque acrylics).
    - **Subtle flat-face specular clearcoat overlay:** Render a lightweight specular-only overlay pass on the cap faces (using the same extruded cap groups with `meshPhysicalMaterial` set to `transparent: true`, `opacity: 0.08–0.14`, `color: "#ffffff"`, `roughness: 0.06`, `clearcoat: 1.0`, `depthWrite: false`, `polygonOffset: true`, `polygonOffsetFactor: -1`, `polygonOffsetUnits: -1`) so rotating the acrylic catches realistic window specular sheen at oblique angles without altering straight-on artwork hues. Gate this overlay with a clean internal toggle/guard so if oblique testing on clear/opaque or die-cut shows any z-fighting or depth-sorting seam, it can be safely disabled while retaining PBR edges + metal hardware.
  - Dispose `ExtrudeGeometry` in a `useEffect` cleanup whenever geometry recomputes or `KeychainMesh` unmounts.

### 6. Async race safety, caching, and resource ownership

- Maintain a module-level GLTF part loader cache (keyed by asset URL) that stores shared parsed `BufferGeometry` promises without mutating cached scene nodes. Each `HardwareModel3D` mount clones or instantiates its own `MeshStandardMaterial` and disposes only instance-owned materials on unmount — never disposing shared cached geometries.
- Track a monotonic load-request ID / `active` cancellation flag inside `HardwareModel3D` and `Preview3DEnvironment`; call `invalidate()` only if the completed request still matches the current mount and ring selection.
- When `HardwareModel3D` catches a fetch/parse error, flip local per-ring fallback state to render legacy `RingPlane` immediately and trigger `invalidate()`, preserving the rest of the 3D scene and 2D fallback.

### 7. Feature switch & rollback (`VF04`)

- Helper `isEnhanced3dPreviewEnabled(search?: string)`:
  - Reads `process.env.NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED !== "false"` (defaults to enabled `"true"`, matching `.env.example`, `.dev.vars.example`, and `cloudflare.config.ts`).
  - If `search` contains `legacy3d=1`, returns `false` on the client for instant side-by-side QA without modifying env vars.
  - When `false`, `Preview3D.tsx` skips mounting `Preview3DEnvironment` and `HardwareModel3D`, rendering legacy unlit `KeychainMesh` + 2D sprite `RingPlane` with **zero** `.glb`/`.hdr` network requests.

## Risks / Trade-offs

- **[Risk] `ring-01` 3D silhouette (split-ring + chain) differs visually from 2D/PNG `ring-01` (carabiner head + chain)** → Explicitly accepted by owner (A1) to maximize 3D first-impression fidelity on default config; documented in provenance/QA notes and reversible via feature flag; all rings remain `approval: "unapproved-demo"`.
- **[Risk] Specular clearcoat overlay on clear acrylic caps could cause z-fighting or alpha sorting artifacts at oblique angles** → Use `polygonOffset`, `depthWrite={false}`, and low specular opacity; verify on clear, opaque, transparent-PNG, and die-cut fixtures, with immediate clean fallback to PBR side-only if artifacts appear.
- **[Risk] 5 mm acrylic thickness vs jump ring inner opening (~4.9 mm)** → Calibrate jump ring Z-clearance / Y-offset in `hardware3d.ts` and test both `thicknessMm = 3` and `thicknessMm = 5` in front, side, and oblique views to avoid visible clipping through the lug face.
- **[Risk] `hotel_room_1k.hdr` (1.50 MiB raw) transfer time on slow mobile networks** → Strictly lazy-loaded only when 3D opens; 3D renders immediately with fallback lights while HDRI streams in, then calls `invalidate()` upon PMREM ready; never blocks 2D entry or export.
- **[Risk] Existing regex assertions in `scripts/tests/keychain-render.test.mjs`** → Preserve `ClassicConnector` in `RingPlane.tsx` and `attach="material-0/1/2"` slots in `KeychainMesh.tsx` so behavioral invariants stay intact, updating any overly brittle string assertions only with equivalent stronger behavioral tests.

## Migration Plan

1. Copy only the 3 verified web-LOD GLBs and 1K HDRI from `openspec/idea/builder-keychain/daerong-asset-research/` into `public/keychain/3d/`, verify SHA-256 checksums, and add `docs/keychain-3d-asset-provenance.md`.
2. Update `cloudflare.config.ts`, `.env.example`, and `.dev.vars.example` with static bypass rules (`!/keychain/*.glb`, `!/keychain/*.hdr`) and `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED="true"`.
3. Implement pure `hardware3d.ts` adapter, `Preview3DEnvironment.tsx`, `HardwareModel3D.tsx`, and updates to `render3dTexture.ts`, `KeychainMesh.tsx`, `RingPlane.tsx`, and `Preview3D.tsx`.
4. Verify unit tests (`scripts/tests/keychain-*.test.mjs`), asset routing (`check-asset-routing.mjs`), lint, TypeScript, `pnpm build:vinext`, and browser visual/network/fallback QA (desktop + mobile viewport + `?legacy3d=1` rollback).
5. **Rollback:** Set `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false` (or revert the change commit). No database, CMS schema, snapshot, or localStorage migration is needed.
