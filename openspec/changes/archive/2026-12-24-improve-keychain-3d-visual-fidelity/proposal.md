# Proposal

## Why

Phase 1 (`improve-keychain-first-preview`, archived at commit `f149999`) stabilized the guest-first 2D preview and PNG/share-link workflow on `/builder/keychain`, but the optional 3D view still renders unlit flat `meshBasicMaterial` acrylic slabs, 2D PNG billboard hardware planes, and `CanvasTexture` surfaces missing explicit sRGB color-space tagging without environment reflections. Now that web-optimized MIT hardware part GLBs (`ChetasLua/xbox360-keychain-threejs`) and a CC0 indoor HDRI (`Poly Haven hotel_room_1k.hdr`) have been audited and checksum-verified, we can upgrade 3D material and hardware visual fidelity (Phase 2A-V) while keeping 2D default entry, PNG export, media uploads, and snapshot contracts untouched.

## What Changes

- **Self-hosted, lazy-loaded 3D visual assets & provenance (`public/keychain/3d/`):**
  - Ship only the 3 web-optimized MIT part GLBs (`xbox360-splitring-web.glb`, `xbox360-jumpring-web.glb`, `xbox360-link-web.glb` — `141,840 B` total across 3 parts, enabling configurable alternating chain-link assembly) and CC0 `hotel_room_1k.hdr` (`1,572,830 B`), for a total raw 3D static payload of `1,714,670 B` (~1.64 MiB), fetched **only** when the user opens 3D preview (`0 B` on initial 2D entry).
  - Never ship full-resolution GLBs or duplicate assembly bundles; document upstream URLs, licenses, notices, byte counts, and verified SHA-256 checksums in `docs/keychain-3d-asset-provenance.md`.
  - Add static-asset bypass rules (`!/keychain/*.glb`, `!/keychain/*.hdr`) to `cloudflare.config.ts` so `scripts/migration/check-asset-routing.mjs` passes with 26/100 rules.
- **PBR environment lighting & color-stable acrylic materials (`Preview3D.tsx`, `KeychainMesh.tsx`, `render3dTexture.ts`):**
  - Lazily load `hotel_room_1k.hdr` via Three.js `HDRLoader`/`RGBELoader` + `PMREMGenerator` on 3D mount (hidden from scene background by default), with explicit PMREM disposal and graceful fallback to existing directional/ambient lighting on load error.
  - Fix `render3dTexture.ts` to assign `texture.colorSpace = SRGBColorSpace`.
  - Keep printed front/back artwork faces (`material-0`, `material-1`) on color-stable `meshBasicMaterial` (`toneMapped={false}`) so artwork colors never shift under warm HDRI lighting; upgrade the extruded acrylic side/bevel (`material-2`) to PBR `meshPhysicalMaterial` for both clear and opaque acrylics, plus an ultra-subtle clearcoat/specular reflection overlay shell on the flat faces (with `polygonOffset` and safe disable guard against z-fighting).
  - Dispose extruded `BufferGeometry` and cloned/created GPU resources cleanly on geometry updates and unmount.
- **3D hardware part adapter & hole-anchored interlinking (`RingPlane.tsx` + pure hardware adapter):**
  - Compose real-world millimeter 3D hardware (`scale = 1000` applied once at the m → mm adapter boundary) from the 3 part GLBs (`jumpring` rotated 90° around Y into the YZ plane to pass through the Ø4 mm acrylic hole, alternating 90°-rotated `link` chain segments with verified clearance, and `splitring` facing ±Z), anchored to the current `frame.hole` world coordinates for both `frame` and smooth `die-cut` shapes across all sizes (`3–10 cm`) and thicknesses (`3–5 mm`) without scaling hardware by artwork size.
  - Apply owner-approved illustrative visualization mapping (all catalog rings remain `approval: "unapproved-demo"`, no SKU certification implied):
    - **Silver 3D GLB:** `ring-01` (default, prioritized so guests immediately see 3D hardware on opening 3D while keeping 2D/PNG sprite unchanged), `ring-03`, `ring-04`.
    - **Gold 3D GLB:** `ring-07`.
    - **2D sprite fallback (unchanged `RingPlane`):** `ring-02`, `ring-05`, `ring-06`, `ring-08`, `ring-09`, `ring-10`, plus automatic fallback for any GLB load failure.
  - Isolate cloned materials/nodes per instance, guard against stale async loads when switching rings rapidly, and keep `frameloop="demand"` with zero idle animation loops.
- **Reversible feature flag & QA rollback switch (`VF04`):**
  - Wire `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED` (default `"true"` in `.env.example`, `.dev.vars.example`, and `cloudflare.config.ts`) so disabling it instantly reverts to legacy unlit 3D + 2D sprite hardware with zero GLB/HDR requests and zero snapshot/config migration.
  - Support a client-side read-only `?legacy3d=1` query override (never persisted in canonical config, snapshot fingerprint, or analytics) for side-by-side before/after QA on identical designs and `?design=<id>` links.
- **Non-goals / explicit exclusions:**
  - No changes to 2D preview (`Preview2D.tsx`), `renderPng.ts` (6 showcase PNG variants), canonical `KeychainConfig` schema/fingerprint, `keychain-media-uploads`, `keychain-snapshot-cms`, or `data/keychain/catalog.ts` IDs/approval flags.
  - No stage backdrops/camera presets/size-reference overlays (Phase 2A-I), pendulum physics or procedural ball-chain `ring-06` (Phase 2B), 2-sided customer proof sheet (Phase 3), production mm SOP/10 mm vs 8 mm lug changes/SVG/ZIP/PSD export (Phase 4–6), AI/ONNX models, checkout, pricing, or deployment.

## Capabilities

### New Capabilities

_(None — extends existing `keychain-preview-experience` capability without duplicating media upload or snapshot CMS contracts.)_

### Modified Capabilities

- `keychain-preview-experience`: Extend 3D preview requirements with lazy-loaded PBR acrylic/HDRI and mapped 3D hardware visualization (`VF01`), resilient async resource lifecycle and asset-failure fallback (`VF02`), strict isolation from canonical design/PNG/snapshot contracts (`VF03`), and documented asset provenance with reversible legacy-3D rollback (`VF04`).

## Impact

- **3D preview & render helpers:** `components/keychain-builder/preview/Preview3D.tsx`, `components/keychain-builder/preview/KeychainMesh.tsx`, `components/keychain-builder/preview/RingPlane.tsx`, `components/keychain-builder/render/render3dTexture.ts`, plus new pure visualization helpers (e.g., `components/keychain-builder/preview/hardware3d.ts`, `components/keychain-builder/preview/HardwareModel3D.tsx`, `components/keychain-builder/preview/Preview3DEnvironment.tsx`).
- **Static assets & routing:** `public/keychain/3d/xbox360-{splitring,jumpring,link}-web.glb`, `public/keychain/3d/hotel_room_1k.hdr`, `cloudflare.config.ts`, `docs/keychain-3d-asset-provenance.md`.
- **Feature switch config:** `.env.example`, `.dev.vars.example`, `cloudflare.config.ts`.
- **Tests:** `scripts/tests/keychain-render.test.mjs` and focused new unit/provenance tests (e.g., `scripts/tests/keychain-3d-hardware.test.mjs`), plus existing `keychain-*.test.mjs` suites and `scripts/migration/check-asset-routing.mjs`.
- **Dependencies:** Zero new npm packages required (uses installed `three@0.187.0`, `@react-three/fiber@9.8.2`, `@react-three/drei@10.7.9`).
- **Unchanged systems:** `Preview2D.tsx`, `renderPng.ts`, `useExportDesign.ts`, `ExportDialog.tsx`, `useKeychainState.ts`, `data/keychain/catalog.ts`, `utils/keychainAnalytics.ts`, `openspec/specs/keychain-media-uploads/spec.md`, `openspec/specs/keychain-snapshot-cms/spec.md`.
