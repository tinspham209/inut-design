# Design

## Context

See `proposal.md` for motivation and approved Grill decisions (`Q1-A` through `Q7-A`).

Current baseline at `HEAD` (`85af674`):
- `Preview3D.tsx` renders `<Canvas frameloop="demand" dpr={[1, 1.5]} />` with `OrbitControls` (`enableDamping={false}`, `enablePan={false}`), `CameraSide` setting `(0, 0, ±cameraDistance)`, `KeychainMesh`, `HardwareModel3D` / `RingPlane`, `Preview3DEnvironment`, `WebglContextGuard`, and `dieCutPending` overlay.
- `KeychainMesh.tsx` assigns planar UV `mapCenteredGeometryToFrameUv(x, y, worldWidth, worldHeight)` (`u = (x + w/2) / w`) to both front (`material-1`, `+Z`) and rear (`material-0`, `-Z`) caps, and applies `capOpacity = clearAcrylic ? 0.85 : 1` in `resolveKeychainAcrylicMaterials`.
- `render3dTexture.ts` invokes `renderKeychain2d(canvas, frame, config, image, side, undefined, undefined, { isTexture: true })`. Because `render2d.ts` draws `frame.cutPath` in unmirrored SVG coordinates and mirrors `through-acrylic`/`mirror-front` (while leaving `custom` unmirrored), viewing the `-Z` cap in 3D — where screen-left is `+X` (`u = 1`) and screen-right is `-X` (`u = 0`) — flips `custom` horizontally (`"2ND / BACK"` → `"DN2 / KCAB"`) and double-mirrors `through-acrylic`/`mirror-front`.
- `Preview2D.tsx` and `Preview3D.tsx` hardcode dark stage backgrounds (`#17181e`), share `PreviewToolbar.tsx` (`9` icon buttons at `32×32 px` without explicit `role="group"` labels), and hold `session.view` (`"front" | "back"`) in `useKeychainState.ts` to govern both 2D face / editable face (`get3dEditableFace`) and `ExportDialog` active export face.
- `utils/keychainAnalytics.ts` uses an immutable non-PII allowlist; `scripts/tests/keychain-render.test.mjs` and `scripts/test-keychain-browser.mjs` enforce `frameloop="demand"`, `60vh` mobile preview, `<= 48vh` Bottom Sheet, zero fixed sticky footer, and zero horizontal overflow.

## Goals / Non-Goals

**Goals:**
- Pure, unit-testable stage-view logic (`stageView.ts`) for camera presets (`front`, `oblique`, `back`), reset resolution, shared backdrops (`dark`, `neutral`, `light`), and 3D rear-face texture transform rules.
- Physically accurate 3D rear-face orientation across all five `backMode`s (`through-acrylic`, `mirror-front`, `custom`, `white`, `material`) that keeps asymmetric die-cut and frame silhouettes 100% aligned with `KeychainMesh` UVs and leaves 2D preview and all six `renderPng.ts` outputs byte/pixel-identical.
- Reduced cross-face text bleed-through for enhanced 3D dual-sided clear acrylic (`custom`, `mirror-front`) while keeping clear acrylic borders and the Ø4 mm hole transparent and preserving `0.85` opacity for `through-acrylic` and `?legacy3d=1`.
- Accessible, keyboard-operable, mobile-ergonomic separation between model/camera controls and face-labeled artwork alignment controls (`>= 44×44 CSS px` primary mobile touch targets) within the existing `60vh` mobile preview and `<= 48vh` Bottom Sheet layout.
- Demand-only rendering (`frameloop="demand"`, `0` idle rAF/draw calls), full `prefers-reduced-motion` compatibility, and full WebGL-disabled 2D/PNG export fallback.

**Non-Goals:**
- No mutation of `KeychainConfig`, `session.view` from 3D camera presets, design fingerprint, `useExportDesign.ts`, `ExportDialog.tsx`, `renderPng.ts`, `data/keychain/catalog.ts`, or `utils/keychainAnalytics.ts`.
- No swing/pendulum animation, A/B variant comparison, procedural ball-chain (Phase 2B), 2-sided proof sheet (Phase 3), or workshop production export (Phase 4–6).
- No changes to `ExtrudeGeometry` (`curveSegments: 12`) or `SVGLoader.createShapes()`.
- No new npm dependencies, new static assets, or Cloudflare deployment.

## Decisions

### Decision 1: Pure `stageView.ts` helper for Camera Presets, Backdrops, and 3D Back Texture Policy (`VI01`, `VI02`, `VI04`)

Create `components/keychain-builder/preview/stageView.ts` with zero DOM/Three.js side effects so Node unit tests can validate every matrix case directly:
- **Camera presets (`CameraViewPreset = "front" | "oblique" | "back"`):**
  - `getCameraPresetPose(preset, distance)`:
    - `"front"` → `position: [0, 0, distance]`, `target: [0, 0, 0]`, `up: [0, 1, 0]`
    - `"back"` → `position: [0, 0, -distance]`, `target: [0, 0, 0]`, `up: [0, 1, 0]`
    - `"oblique"` → spherical azimuth `32°`, elevation `16°` at radius `distance`:
      `x = distance * cos(16°) * sin(32°)`, `y = distance * sin(16°)`, `z = distance * cos(16°) * cos(32°)`
      Vector magnitude equals `distance`, guaranteeing compatibility with `getDefaultCameraDistance(frame, sizeCm, thicknessMm)` across `3–10 cm` and `2–5 mm`.
  - `getResetCameraPreset(view: "front" | "back"): CameraViewPreset` returns `view` so clicking Reset restores the canonical straight-on pose for the active session face at `cameraDistance`.
- **Stage backdrops (`StageBackdropId = "dark" | "neutral" | "light"`):**
  - `STAGE_BACKDROPS` defines deterministic styling tokens for each backdrop:
    - `"dark"` (default): `surfaceBg: "#17181e"`, subtle light grid (`#ffffff05`), dark translucent overlays (`rgba(16, 17, 22, 0.88)`), light status text (`#d6d7df`).
    - `"neutral"`: `surfaceBg: "#6e7380"`, subtle grid (`#ffffff14`), dark translucent overlays (`rgba(16, 17, 22, 0.90)`), pure white high-contrast status/error text (`#ffffff`, `4.74:1` on `#6e7380`), and `chipErrorText: "#ff9f96"` inside dark translucent fallback/alert cards.
    - `"light"`: `surfaceBg: "#eef1f5"`, subtle dark grid (`#0f172a12`), dark translucent overlay pills (`rgba(16, 17, 22, 0.90)`), dark status text (`#1f2430`) and dark error text (`#b3261e`) for messages directly on the light canvas, and `chipErrorText: "#ff9f96"` inside dark translucent fallback/alert cards.
  - Because `Preview3D` `<Canvas>` uses alpha transparency and `Preview3DEnvironment` sets only `scene.environment` (never `scene.background`), changing `stageBackdrop` updates only the outer stage `Box` CSS and never alters WebGL tone mapping, artwork sRGB values, or exported PNGs.
- **3D rear-face texture orientation policy (`get3dBackTextureOrientation(backMode)`):**
  - Returns explicit mode enum:
    - `"through-acrylic"` | `"mirror-front"` → `"match-front-unmirrored"` (no horizontal mirror in texture space, because `-Z` mesh viewing produces the single physical mirror aligned pixel-for-pixel with the front cap).
    - `"custom"` → `"mirror-before-transform"` (mirror horizontally around `(baseCenterX, baseCenterY)` in texture space *before* applying `transform.xMm`, `transform.yMm`, `transform.rotation`, `transform.flipX`).
    - `"white"` | `"material"` → `"solid-fill"` (no artwork rendered).

*Alternative considered:* Flipping UVs (`u = 1 - u`) on `KeychainMesh` `material-0`. Rejected because `render2d.ts` clips artwork to unmirrored `frame.cutPath`; flipping `u` on `-Z` shifts painted pixels out of asymmetric die-cut or asymmetric frame silhouettes.

### Decision 2: 3D-Texture-Only Rear Orientation Branch in `render2d.ts` + `render3dTexture.ts` (`VI04`)

Keep `renderKeychain2d` default behavior (`!options?.isTexture`) **100% untouched** for `Preview2D.tsx` and `renderPng.ts`.
When `options?.isTexture === true` and `side === "back"`:
1. Resolve orientation via `get3dBackTextureOrientation(config.acrylicId === "clear" ? config.backMode : "material")`.
2. For `"match-front-unmirrored"` (`through-acrylic`, `mirror-front`): set `mirror = false`, leaving `centerX`, `centerY`, `rotation`, `flipX`, and `imageBoundsMm` identical to front so both faces register pixel-for-pixel across symmetric and asymmetric die-cut shapes.
3. For `"mirror-before-transform"` (`custom`): apply:
   ```ts
   ctx.translate(baseCenterX, baseCenterY);
   ctx.scale(-1, 1);
   ctx.translate(transform.xMm / mmPerUnit, transform.yMm / mmPerUnit);
   ctx.rotate((transform.rotation * Math.PI) / 180);
   ctx.scale(transform.scale * (transform.flipX ? -1 : 1), transform.scale);
   ```
   - Proof of correctness on `-Z` view (screen-left = `+X` = `+u`, screen-right = `-X` = `-u`):
     - Identity transform: `"2ND / BACK / ← B"` mirrors once in texture, then `-Z` camera view mirrors it back → reads forward `"2ND / BACK / ← B"`.
     - Positive `xMm`: shifts to `baseCenterX - xMm/mmPerUnit` (`-X` world) → moves **screen-right** on `-Z`, matching 2D.
     - Positive `rotation` (`+90°`): handedness flips once in texture and flips back on `-Z` → rotates **clockwise** on `-Z`, matching 2D.
     - `flipX`: flips horizontally on `-Z`, matching 2D.
     - `frame.cutPath` clip remains unmirrored → 100% registered with the 3D extruded mesh on asymmetric die-cut silhouettes.
4. Because both enhanced 3D and `?legacy3d=1` call `createDesignTexture`, both modes automatically benefit from the corrected rear-face orientation without breaking PBR/GLB rollback.

*Alternative considered:* Modifying `getBackRenderSource` in `renderModel.ts`. Rejected because `renderModel.ts` expresses the 2D physical viewing contract tested by existing unit tests and shared by 2D/PNG semantics; keeping the `-Z` projection compensation isolated to the 3D texture boundary avoids leaking WebGL projection details into 2D/PNG contracts.

### Decision 3: Enhanced 3D Dual-Sided Clear-Acrylic `capOpacity` (`VI04`)

Extend `resolveKeychainAcrylicMaterials(acrylicId, enhanced, enableCapSpecularOverlay, backMode = "through-acrylic")` in `KeychainMesh.tsx`:
- Keep default `backMode = "through-acrylic"` so all existing 2- and 3-argument callers and tests remain backward compatible.
- In enhanced mode (`enhanced === true`) with `clearAcrylic === true`:
  - `backMode === "custom" || backMode === "mirror-front"` → `capOpacity = 1.0`. Both `material-0` (`transparent={!opaqueBack}`) and `material-1` (`transparent={clearAcrylic}`) remain `transparent={true}`, so clear acrylic borders (`rgba(183, 220, 240, 0.28)`) and the Ø4 mm hole stay transparent while solid printed artwork (`alpha = 1`) blocks opposite-face bleed-through.
  - `backMode === "through-acrylic"` (and `"white"` front cap) → `capOpacity = 0.85` preserved.
- In legacy mode (`enhanced === false` / `?legacy3d=1`): `capOpacity` remains `0.85` for all clear modes.
- Keep `ExtrudeGeometry` (`curveSegments: 12`) and `SVGLoader.createShapes()` unchanged.

### Decision 4: Demand-Driven 3D Camera Controller Without Mutating `session.view` (`VI01`)

Inside `Preview3D.tsx`:
- Hold local state `cameraPreset: CameraViewPreset | null` initialized from `view` (`"front"` or `"back"`), plus a monotonic `cameraCommandSeq` counter so clicking the currently active preset or Reset re-applies the pose even after zooming.
- Replace `CameraSide` with `CameraRig` reading `{ preset, commandSeq, distance, controlsRef, programmaticMoveRef }`:
  - On `preset` / `commandSeq` / `distance` change (when `preset !== null`), set `programmaticMoveRef.current = true`, apply `getCameraPresetPose(preset, distance)` to `camera.position`, `camera.up`, `controls.target`, call `camera.lookAt(0, 0, 0)`, `camera.updateProjectionMatrix()`, `controls.update()`, `invalidate()`, and release `programmaticMoveRef.current = false` on the next microtask/frame-safe boundary.
  - Attach `OrbitControls` `onStart` handler: when `!programmaticMoveRef.current`, set `cameraPreset` to `null` (manual orbit) so no preset button falsely reports `aria-pressed="true"`.
  - When parent `view` prop changes (e.g., user switched face in 2D before re-entering 3D), sync `cameraPreset` to `view` without dispatching any `KeychainAction`.
- Never call `dispatch({ type: "set-view", ... })` from 3D camera presets, preserving exact isolation from `ExportDialog` active export face and `KeychainConfig`.
- Keep `frameloop="demand"`, `enableDamping={false}`, `enablePan={false}`, zero `requestAnimationFrame` loops, and zero `autoRotate`/`setInterval`.

### Decision 5: Accessible Separation of Controls & Mobile `60vh` Ergonomics (`VI02`, `VI03`)

- **Shared backdrop state:** Hold `stageBackdrop: StageBackdropId` (`"dark"` default) in `KeychainBuilder.tsx` and pass `backdrop` + `onBackdropChange` to both `Preview2D` and `LazyPreview3D` (and read-only `backdrop` to `Preview3DLoading` so switching 2D → 3D has zero backdrop flash).
- **Header & control layout:**
  - **Preview header (`.keychain-preview-header`):**
    - On **2D**: left group `Mặt trước | Mặt sau` (`role="group" aria-label="Chọn mặt xem"`), center/right-adjacent compact backdrop group (`role="group" aria-label="Nền sân khấu"` with 3 labeled buttons `Tối`, `Trung tính`, `Sáng` + swatch dot + `aria-pressed`), far right `2D | 3D`.
    - On **3D**: left group camera presets `Trước | Nghiêng | Sau` (`role="group" aria-label="Góc nhìn 3D"` with `aria-pressed`), center/right-adjacent compact backdrop group (`Tối`, `Trung tính`, `Sáng`), far right `2D | 3D`.
    - On **mobile (`< 900px`)**: enforce `minHeight: 44, minWidth: 44` CSS px on header interactive buttons using a clean horizontal-scroll flex row (`overflowX: "auto"`, `flexWrap: "nowrap"`, hidden scrollbar) with `flexShrink: 0` so there is zero multi-line crowding and zero page horizontal overflow (`scrollWidth <= innerWidth`), while keeping desktop compact (`height: 36px` / single row).
  - **Shared toolbar (`PreviewToolbar.tsx`):**
    - Render two explicit semantic `<Box role="group">` sections with visible compact group headings/dividers and `aria-label`:
      1. `aria-label="Điều khiển góc nhìn"` (`Thu nhỏ góc nhìn`, `Phóng to góc nhìn`, `Đặt lại góc nhìn`, `Toàn màn hình`).
      2. `aria-label={Căn chỉnh ${artworkLabel}}` (`Xoay ${artworkLabel} 90°`, `Lật ${artworkLabel}`, `Thu nhỏ ${artworkLabel}`, `Phóng to ${artworkLabel}`, `Đặt lại ${artworkLabel}`).
    - Use precise `artworkLabel`: `"ảnh mặt sau"` when `editableFace === "backCustom"`, and `"ảnh mặt trước"` otherwise (replacing the ambiguous `"ảnh in"` so guests always know which face alignment controls modify).
    - On **mobile (`< 900px`)**: render the toolbar as a compact single horizontal scroll strip (`display: flex`, `flexWrap: "nowrap"`, `overflowX: "auto"`) with `44×44 CSS px` buttons and a clear vertical divider + compact face badge so the toolbar consumes only one `44 px` band above the canvas inside the `60vh` stage instead of two wrapped rows!
    - On **desktop (`>= 900px`)**: keep the sleek vertical left rail (`width: 36–40px`) with explicit group divider and tooltips/aria-labels, plus a concise non-intrusive stage hint chip at the bottom of the 3D canvas (`"Kéo để xoay mô hình · Căn ảnh: Mặt trước"` / `"Mặt sau"`) clear of the upper split ring across all 3–10 cm sizes and oblique/front/back presets (and stacked cleanly above the `Ảnh mẫu cục bộ` pill when `isDemoSample` is active).
  - On **mobile (`< 900px`)**: add subtle non-interactive right-edge fade overlays on scrollable horizontal strips (header left group and toolbar) so clipped items communicate horizontal scrollability without dimming the pinned `2D | 3D` toggle.
  - On **WebGL error fallback**: render the alert message and contained `Quay lại 2D` button inside a high-contrast `chipBg` card (`#ff9f96` error text and `#111217` on `#f47a28` CTA, achieving `>= 6.8:1` text contrast across Dark, Neutral, and Light backdrops).
- **Test contract migration:** Update structural assertions in `scripts/tests/keychain-render.test.mjs` that previously checked old 3D header static copy (`"Xoay mô hình để xem hai mặt"`) or old `32 px` mobile toolbar grid, replacing them with stronger behavioral assertions for the new accessible groups, `44×44 px` mobile touch targets, zero `set-view` mutation in 3D, `frameloop="demand"`, and exact 2D/PNG invariance.

## Risks / Trade-offs

- **[Risk] Programmatic camera preset updates triggering `OrbitControls` `onStart`/`onChange` and immediately clearing the active preset highlight.** → Mitigation: Guard programmatic moves with `programmaticMoveRef` and only clear `cameraPreset` on user-initiated `onStart` events; verify with Playwright/agent-browser clicking presets and dragging the canvas.
- **[Risk] Subtle pixel difference in 2D preview or exported PNGs caused by editing `render2d.ts`.** → Mitigation: Gate every 3D rear-face orientation branch strictly behind `side === "back" && Boolean(options?.isTexture)` and add automated regression tests comparing canvas draw-call sequences / PNG hashes for default 2D and all 6 `renderPng.ts` variants before and after the change.
- **[Risk] Enhanced 3D `capOpacity = 1.0` on `custom`/`mirror-front` unexpectedly turning clear acrylic borders opaque or introducing z-fighting with `capOverlay`.** → Mitigation: Keep `transparent={clearAcrylic}` / `transparent={!opaqueBack}` strictly `true` so alpha `< 1` borders in the canvas texture remain transparent; inspect real browser screenshots of clear `custom`, `mirror-front`, and `through-acrylic` from front, oblique, and back angles before accepting.
- **[Risk] Mobile `44×44 px` controls reducing visible canvas height inside `60vh` or causing horizontal overflow at `360×800`.** → Mitigation: Use single-row `overflowX: "auto"` flex strips on mobile (2 compact rows total: header + toolbar) rather than wrapped multi-row grids, and verify computed bounding rects, canvas height, and `scrollWidth <= innerWidth` on both `360×800` and `390×844` in real Chromium.
- **[Risk] Low text/badge contrast on the Light stage backdrop (`#eef1f5`).** → Mitigation: Keep dark translucent containers (`rgba(16, 17, 22, 0.90)`) for floating badges/hints/errors and dark text (`#1f2430`) for bare status text over Light backdrop; visually verify all 3 backdrops in screenshots.

## Migration Plan

- **Zero data/schema migration:** All changes are client-side visualization and UI controls; existing v1 `?design=<id>` snapshots hydrate identically.
- **Rollback strategy:**
  - `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false` or `?legacy3d=1` continues to restore legacy unlit 3D acrylic (`capOpacity = 0.85`, no HDRI, 2D sprite hardware) while keeping camera presets, backdrops, and the 3D rear-face orientation fix functional.
  - Reverting the single PR restores prior UI cleanly with zero backend or storage impact.
