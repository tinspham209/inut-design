# Proposal

## Why

Phase 2A-V (`improve-keychain-3d-visual-fidelity`, archived at commit `85af674`) upgraded `/builder/keychain` 3D visuals with PBR acrylic edges, lazy HDRI reflections, and real-world millimeter GLB hardware, yet guests still lack deliberate 3D camera presets (front, 3/4 oblique, back), stage backdrops to inspect opaque white artwork or clear acrylic edges, and clear visual/accessible separation between orbiting the 3D model versus aligning printed artwork. In addition, Phase 2A-V confirmed a pre-existing 3D rear-face orientation defect where `custom` back text renders horizontally mirrored (`"2ND / BACK / ← B"` → `"DN2 / KCAB / B →"`) and `through-acrylic` / `mirror-front` suffer double-mirroring on the `-Z` cap, alongside subtle clear-acrylic bleed-through between dual-sided printed faces. Phase 2A-I (`improve-keychain-3d-view-and-interaction`) resolves these interaction, stage inspection, rear-face fidelity, and accessibility gaps while preserving 2D defaults, all six showcase PNG outputs, snapshot compatibility, and visualization-only isolation.

## What Changes

- **3D rear-face orientation fix across all five `backMode`s & clear dual-sided cap opacity tuning (Q1-A, Q2-A):**
  - Correct rear-face texture rendering strictly inside the 3D texture pipeline (`render3dTexture.ts` + explicit 3D-texture option in `render2d.ts`) while keeping `KeychainMesh` planar UV mapping (`mapCenteredGeometryToFrameUv`) unchanged so asymmetric frames and smooth die-cut silhouettes remain 100% aligned with the 3D mesh:
    - `through-acrylic` and `mirror-front`: omit the redundant 2D horizontal mirror when generating the `-Z` 3D texture so viewing the back cap naturally produces the single physical mirror aligned pixel-for-pixel with the front face.
    - `custom`: horizontally mirror the custom artwork around its center in 3D texture space *before* applying `transform` (`xMm`, `yMm`, `rotation`, `flipX`) so viewing `-Z` renders readable forward text (`"2ND / BACK / ← B"`) with pan, rotation, and flip matching 2D expectations.
    - `white` and `material`: remain unchanged solid fills.
  - Apply the 3D rear-face texture orientation fix consistently across both enhanced 3D and legacy `?legacy3d=1` (via shared `createDesignTexture`) without breaking PBR/GLB rollback.
  - Keep `Preview2D.tsx` / `render2d.ts` default output and all six existing `renderPng.ts` variants (`full-keychain` & `charm-only` × `1×`/`2×`/`3×`) strictly unchanged.
  - In enhanced 3D only, keep `capOpacity = 0.85` for `through-acrylic` (preserving clear see-through cues) and raise `capOpacity` to `1.0` (while retaining `transparent: true` so clear acrylic borders and the Ø4 mm hole stay transparent) for dual-sided printed modes (`custom` and `mirror-front`) to eliminate cross-face text bleed-through; legacy 3D retains `capOpacity = 0.85`.
- **Intentional 3D camera view presets & reset (Q3-A, Q6-A):**
  - Provide quick 3D camera presets — **Mặt trước** (`front`), **Góc nghiêng** (`oblique` 3/4 view showcasing acrylic thickness, bevels, and 3D hardware), **Mặt sau** (`back`), and **Đặt lại góc nhìn** (`reset`) — computed from `getDefaultCameraDistance(frame, sizeCm, thicknessMm)` across all supported sizes (`3–10 cm`) and thicknesses (`2–5 mm`).
  - Keep camera preset state strictly visualization-only inside 3D preview: changing presets or orbiting never mutates `session.view`, `KeychainConfig`, geometry revisions, snapshot fingerprint, or active PNG export face.
  - Transition camera presets instantaneously in a single demand-rendered frame (`invalidate()`) with zero recurring `requestAnimationFrame` loops, automatically honoring `prefers-reduced-motion` and keeping idle draw/rAF count at `0`. Defer swing/pendulum motion to Phase 2B.
- **Shared stage backdrops for 2D & 3D (Q4-A):**
  - Add a shared visualization-only `stageBackdrop` control (`"dark"` default, `"neutral"`, `"light"`) held in `KeychainBuilder` and applied consistently across both `Preview2D` and `Preview3D` stage containers so guests can inspect white ink, dark ink, and transparent edges seamlessly across 2D ↔ 3D switches.
  - Keep the 3D `<Canvas>` transparent over the CSS stage backdrop (never exposing HDRI as `scene.background`), preserve sRGB color-stable artwork (`toneMapped={false}`), maintain readable contrast on stage overlays/badges across all three backdrops, and never alter the transparent background of exported PNGs.
- **Clear separation of model viewing vs artwork alignment & mobile/keyboard accessibility (Q5-A):**
  - Explicitly separate stage/camera controls from artwork alignment controls using labeled `role="group"` containers (`Điều khiển góc nhìn` vs `Căn chỉnh ảnh mặt trước` / `Căn chỉnh ảnh mặt sau`), visible active-face context, and concise stage guidance clarifying that dragging on the 3D canvas orbits the model rather than shifting printed artwork.
  - Ensure all primary interactive view, backdrop, and alignment controls are keyboard operable with explicit `aria-label` and `aria-pressed`/`aria-current` states, enforce `>= 44×44 CSS px` touch targets for primary mobile actions without awkward wrapping or horizontal overflow on `360×800` and `390×844`, and preserve the `60vh` mobile preview stage, `<= 48vh` Bottom Sheet, and absence of a fixed sticky footer.
- **Strict scope & non-goals (Q6-A, Q7-A):**
  - Add zero new analytics events and keep `utils/keychainAnalytics.ts` allowlists unchanged.
  - Keep `ExtrudeGeometry` (`curveSegments: 12`) and `SVGLoader.createShapes()` unchanged in this phase to avoid geometry regression.
  - No swing/pendulum animation, A/B variant comparison, procedural ball-chain (Phase 2B), 2-sided customer proof sheet (Phase 3), production mm/hole/preflight/SVG/ZIP/PSD export (Phase 4–6), catalog approval changes, cart/checkout/pricing changes, or Cloudflare deployment.

## Capabilities

### New Capabilities

_(None — extends existing `keychain-preview-experience` capability.)_

### Modified Capabilities

- `keychain-preview-experience`: Add normative requirements for 3D camera view presets & visualization-only isolation (`VI01`), shared 2D/3D stage backdrops without export/HDRI leakage (`VI02`), clear accessible separation between model orbit/view controls and face-labeled artwork alignment (`VI03`), and physically accurate 3D rear-face texture orientation across all five `backMode`s with dual-sided clear-acrylic bleed-through reduction while preserving 2D and showcase PNG outputs (`VI04`).

## Impact

- **Preview & rendering modules:**
  - `components/keychain-builder/KeychainBuilder.tsx` (shared `stageBackdrop` visualization-only state passed to 2D/3D previews).
  - `components/keychain-builder/preview/stageView.ts` (new pure helper for camera preset vectors/angles, reset resolution, stage backdrop palettes, and 3D rear-face texture orientation policy).
  - `components/keychain-builder/preview/Preview3D.tsx` & `components/keychain-builder/preview/Preview3DLoading.tsx` (camera preset controls, backdrop switcher, model-orbit vs artwork-alignment separation, demand-only `invalidate()`).
  - `components/keychain-builder/preview/Preview2D.tsx` (shared backdrop switcher & stage styling, preserving 2D canvas pixels and pan/zoom behavior).
  - `components/keychain-builder/preview/PreviewToolbar.tsx` (accessible `role="group"` separation, active face labeling, mobile `>= 44×44 CSS px` ergonomics without overflow or crowding `60vh`).
  - `components/keychain-builder/preview/KeychainMesh.tsx` (enhanced 3D `capOpacity = 1.0` for `custom` / `mirror-front` while retaining `transparent: true` and `0.85` for `through-acrylic` & legacy 3D; UV mapping and `ExtrudeGeometry` unchanged).
  - `components/keychain-builder/render/render2d.ts` & `components/keychain-builder/render/render3dTexture.ts` (3D texture-only back-face orientation handling across all five `backMode`s; default 2D and PNG rendering untouched).
- **Tests & verification:**
  - `scripts/tests/keychain-render.test.mjs`, `scripts/tests/keychain-3d-hardware.test.mjs`, and new focused unit tests (e.g., `scripts/tests/keychain-3d-view.test.mjs`) covering camera preset math, backdrop isolation, 5-mode 3D back orientation vs exact 2D/6-PNG regression invariance, and non-mutation of `KeychainConfig`.
  - `scripts/test-keychain-browser.mjs` and browser visual QA across desktop (`1440×900`, `1024×768`) and mobile (`390×844`, `360×800`) including WebGL-disabled PNG export and `?legacy3d=1`.
- **Dependencies:** Zero new npm packages; zero new static assets (`public/keychain/3d/` unchanged).
- **Unchanged contracts:** `types.ts` (`KeychainConfig` v1), `hooks/useKeychainState.ts` canonical reducer, `hooks/useExportDesign.ts`, `ExportDialog.tsx`, `render/renderPng.ts`, `data/keychain/catalog.ts`, `utils/keychainAnalytics.ts`, `openspec/specs/keychain-media-uploads/spec.md`, `openspec/specs/keychain-snapshot-cms/spec.md`.
