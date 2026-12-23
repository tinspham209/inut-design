# Design

## Context

See `proposal.md` (`Why` and `What Changes`) for verified HEAD (`42b00da`) gaps and user outcomes, and `specs/keychain-preview-experience/spec.md` for normative behavior.

Current builder architecture at HEAD:
- `components/keychain-builder/KeychainBuilder.tsx` orchestrates `useKeychainState`, `LocalMediaStore` (`deferredUpload.ts`), `useDieCutGeometry`, `useBackgroundRemoval`, `useLoadDesign`, `useExportDesign`, `Preview2D`, and `LazyPreview3D` (`next/dynamic` with `ssr: false`).
- `components/keychain-builder/preview/Preview3D.tsx` renders an on-demand R3F Canvas (`frameloop="demand"`) with `SceneBoundary` and initial `gl.getContext()` verification, but has no runtime `webglcontextlost` listener yet.
- `data/keychain/catalog.ts` provides 18 demo frames, 10 demo rings (`ring-01`..`ring-10`, all `approval: "unapproved-demo"`), 8 acrylic colors, and `SIZES_CM` (3–10 cm).
- `openspec/specs/keychain-media-uploads/spec.md` and `openspec/specs/keychain-snapshot-cms/spec.md` govern deferred export-time uploads, canonical snapshot normalization, idempotent saves, and `?design=<id>` hydration.
- `scripts/tests/keychain-render.test.mjs` enforces structural/behavioral invariants (`PreviewToolbar` 32×32px, `keychain-preview-header` 32px/28px, `60vh` mobile preview height, `frameloop="demand"`, no auto-motion, custom-back deferred status).
- `scripts/test-keychain-browser.mjs` contains outdated pre-Phase-10 assertions (`"Chỉnh riêng ảnh mặt sau"`, `"Lật ảnh mặt sau"`, `"Xoay góc nhìn"`, and hardcoded old 5-panel `h6` order) that must be cleaned up alongside the Phase 1 UI changes.
- **Typecheck hygiene:** Untracked research reference files under `openspec/idea/builder-keychain/daerong-asset-research/` currently cause `pnpm exec tsc --noEmit` to fail (`TS2307` in `pocketling/src/device/materials.ts`) because `tsconfig.json` includes `**/*.ts` and only excludes `["node_modules"]`.

## Goals / Non-Goals

**Goals:**
- Close Phase 1 (`UX01–UX08`) with minimal, reversible UI and hook edits inside `components/keychain-builder/` without rewriting the builder or altering backend/Sanity contracts.
- Ensure a first-time mobile artist or desktop sales operator can reach a verified showcase PNG + share link with zero guidance, spacious mobile previewing, clear error recovery, and zero stale-revision races.
- Preserve all existing `keychain-media-uploads` and `keychain-snapshot-cms` contracts.

**Non-Goals:**
- 3D PBR materials, GLB hardware meshes, and HDRI lighting (queued next as Phase 2A-V `improve-keychain-3d-visual-fidelity`).
- Stage backdrops, camera presets, pendulum swing, procedural ball chain, or A/B comparison (Phase 2A-I / 2B).
- Changing the 4 mm hanging hole or 10 mm legacy die-cut ear vs 8 mm SOP reconciliation, or adding dual-face composite proofs / ZIP / SVG / PSD production export (Phase 3–6).
- New manual background-removal UI, new npm dependencies, API endpoints, Sanity schemas, or enabling `@imgly/background-removal` / ONNX models.

## Decisions

### 1. Local Demo Sample Architecture (UX01, UX08)
- **Choice:** Ship an owned high-resolution transparent PNG sample at `public/keychain/samples/inut-demo-sample.png` (≥512px, single connected silhouette, `< 300 KB`) and track demo mode with a transient boolean flag (`isDemoSample: boolean`) in `KeychainBuilder` session state.
  - When `"Thử mẫu"` is clicked, set `isDemoSample = true` and dispatch `set-face` on `front` with `{ url: DEMO_SAMPLE_URL, transform: defaultImageTransform }` (`image: undefined`), **without** registering `DEMO_SAMPLE_URL` in `LocalMediaStore` and **without** emitting `keychain_image_upload`.
  - In `KeychainBuilder`'s `removeSolidBackground` die-cut effect, skip `removeSolidBackground` when `isDemoSample === true` because the owned sample is already a clean transparent PNG (so `useDieCutGeometry` directly traces its alpha via `loadSanityImage(DEMO_SAMPLE_URL)` without calling `readKeychainSourceBlob`).
  - Loading `?design=<id>`, selecting any valid real front image, clearing front image, or calling `reset` immediately sets `isDemoSample = false`.
- **Rationale:** Placing `DEMO_SAMPLE_URL` in `config.front.url` while keeping `isDemoSample` outside `LocalMediaStore` and outside Sanity CDN URLs lets `Preview2D`, `Preview3D`, pan/zoom/rotate/flip, frames, rings, back modes, and `useDieCutGeometry` all work natively with zero parallel rendering paths. At the same time, both `isDemoSample === true` and `getDraftExportImageIssue` (which rejects non-blob/non-Sanity URLs as `"invalid-url"`) make it structurally impossible to upload or save the demo sample to Sanity.
- **Alternative rejected:** Keeping the sample URL in a separate shadow prop outside `config.front` (breaks 3D textures, die-cut worker, and transform editing on the sample, or forces duplicating face-resolution logic across 4 components). Also rejected reusing `64×64px` test fixtures from `public/keychain/fixtures/` (severely pixelated on a 440px stage).

### 2. Unified File Input Pipeline & Lightweight Alpha Classification (UX02, UX03)
- **Choice:**
  - Create a focused pure helper (`components/keychain-builder/image/inputSelection.ts`) that normalizes `FileList | File[] | DataTransfer` from `<input type="file">`, `onDrop`, and `paste`:
    - Rejects `files.length > 1` with `"Mỗi lần chọn một ảnh cho mặt này."` before touching state.
    - Ignores `paste` when `isEditableTarget(event.target)` (`<input>`, `<textarea>`, `<select>`, `contentEditable`) or when any modal dialog (`exportOpen || Boolean(pendingAcrylic)`) is open.
    - Resolves target face explicitly: `"backCustom"` only when dropping on the custom-back uploader or pasting while `session.view === "back" && config.backMode === "custom"`; otherwise `"front"`. When pasting resolves to `"front"` while `session.view === "back"`, show a clear toast (`"Đã cập nhật ảnh mặt trước."`) so the user never wonders why the back view did not become a custom image.
  - Integrate lightweight alpha classification directly into `validateAndRegisterLocalImage` in `components/keychain-builder/image/deferredUpload.ts` using the already-decoded `HTMLImageElement` (zero second decode pass):
    - `file.type === "image/jpeg"` → immediate `alphaKind: "opaque"` (0 ms).
    - PNG/WebP → draw once to a bounded `64×64` canvas and check whether any pixel has alpha `< 250` (`"transparent"` vs `"opaque"`).
  - Render a concise, non-blocking Vietnamese guidance line (UX03) below front image status: transparent PNG highlights `"Cắt theo ảnh"`; opaque image notes that its background stays inside a frame and mentions solid black/white backgrounds can try `"Cắt theo ảnh"` using existing local solid-background removal. Keep existing `removeSolidBackground` behavior unchanged.
- **Alternative rejected:** Separate image-decode pipeline inside `inputSelection.ts` (duplicates decode work), adding a new manual solid-background removal button in frame mode (out of Phase 1 scope), or reading `navigator.clipboard.read()` in the background (privacy/permission violation).

### 3. Desktop Priority, Mobile Bottom Sheet (No Sticky Footer) & 3D WebGL Fallback (UX04, UX07)
- **Choice:**
  - **Desktop (`md+`):** Preserve the 2-column split (`Preview` left, `Controls` right) and reorder controls so **`01 Ảnh mặt trước`** appears first above **`02 Hình dáng & móc`**, followed by `03 Mặt sau`, `04 Chất liệu`, and `05 Xuất file`.
  - **Mobile (`xs`):**
    - Preserve the `60vh` preview stage (`minHeight: { xs: "60vh", md: 0 }`) and compact canvas chrome (`PreviewToolbar` `32×32px` and `keychain-preview-header` `28px`) so the artwork canvas stays large and existing toolbar/header contracts remain intact.
    - **Remove the `position: fixed` mobile sticky export footer** and its `pb: calc(88px + env(safe-area-inset-bottom))` gutter, restoring normal safe-area padding (`calc(16px + env(safe-area-inset-bottom))`).
    - Render a compact 4-button group launcher row (`Ảnh`, `Dáng & móc`, `Mặt sau`, `Chất liệu`, each `≥44×44 CSS px`) directly beneath the preview. Tapping a group opens a **Bottom Sheet / MUI Drawer (`anchor="bottom"`)** capped at `maxHeight: "48vh"` with a light translucent backdrop (`rgba(0,0,0,0.28)`) so the upper preview remains visible and updates live while editing. Include an explicit `Đóng` button (`≥44×44 px`) and restore keyboard focus to the triggering group launcher button when the sheet closes.
    - Render the Export section (`Xuất PNG` `≥48px` + 1-line inline readiness status directly above it) naturally in document flow right below the launcher row—accessible with minimal scrolling and zero obstruction of the preview.
    - Enforce `≥44×44 CSS px` touch targets across all primary interactive controls (empty-stage CTAs, 4 group launchers, Bottom Sheet controls, Close button, Export CTA, dialog actions) while explicitly documenting compact canvas chrome (`PreviewToolbar`, `keychain-preview-header`) as excluded from the 44px primary-action rule.
  - **3D `webglcontextlost` resilience (`Preview3D.tsx`):** Attach a `webglcontextlost` listener on `gl.domElement` inside `Canvas` `onCreated` (calling `event.preventDefault()` and `onError("Kết nối đồ họa 3D bị gián đoạn. Quay lại 2D để tiếp tục.")`) and remove the listener cleanly on unmount so WebGL context loss always falls back to 2D with face, artwork, and transforms intact.
- **Alternative rejected:** Shrinking mobile preview to `44vh` (reduces visual impact on mobile), keeping the fixed sticky footer (eats ~88px on mobile and crowds inline blocker text), or enlarging all 9 `PreviewToolbar` buttons to `44×44px` inside the `60vh` box (wastes vertical canvas height).

### 4. Actionable Export Remediation, Dialog Transparency & Revision Safety (UX05, UX06)
- **Choice:**
  - Implement a pure `getExportBlocker(state)` helper (in `inputSelection.ts` or `exportReadiness.ts`) mapping exact conditions (`isDemoSample`, missing front, missing custom back, processing busy, die-cut error, stale/local issue) to `{ message: string; action: "pick-front" | "open-back" | "open-shape" | "wait" }`.
  - Render `blocker.message` as a concise 1-line Vietnamese status directly above `"Xuất PNG"` (desktop Panel 05 and mobile natural-flow Export section). Keep `"Xuất PNG"` clickable (disabled only while loading `?design=<id>` or while an export request is actively running); clicking it while blocked surfaces the actionable message via toast and jumps straight to the needed control (triggers hidden front file picker / opens `Ảnh` sheet on mobile, opens `Mặt sau` sheet or scrolls to Panel `Mặt sau`, or opens `Dáng & móc` when die-cut errored).
  - Extend `ExportDialog.tsx` to display:
    1. Active face indicator (`Mặt đang xuất: Mặt trước` / `Mặt đang xuất: Mặt sau`),
    2. Plain scope labels (`Kèm khoen (móc khóa đầy đủ)` / `Chỉ miếng mica`),
    3. Resolution scale presets (`1×`, `2×`, `3×`),
    4. Pre-export storage/share disclosure: `"Khi bấm Xuất PNG, INUT lưu ảnh đang dùng và cấu hình để tạo liên kết xem lại. Người có liên kết có thể xem mẫu này."`,
    5. Simulation disclaimer: `"Ảnh mô phỏng để trao đổi với INUT, chưa phải file cắt/in sản xuất."`,
    6. Post-export copy action paired with a visible selectable read-only link field fallback when `navigator.clipboard.writeText` is unavailable or rejects.
    7. Reset/track last exported face inside the dialog so switching `Mặt trước` ↔ `Mặt sau` does not mislead the user into thinking the other face was already downloaded.
  - Fix the confirmed async race and stuck-`pending` bug in `useExportDesign.ts`:
    - Maintain `latestRevisionRef` (synced to `configRevision`) and a monotonic `activeExportIdRef`.
    - In the `configRevision` effect: increment `activeExportIdRef.current` and immediately reset `status` to `"idle"`, `link` to `null`, and `error` to `null`—unblocking revision `B` immediately even if revision `A` is still in flight.
    - Before awaiting `manager.exportDesign(...)`, capture `const startedRevision = latestRevisionRef.current; const requestId = ++activeExportIdRef.current;`.
    - Guard `onDownload`, `setLink`, `setStatus`, and `setError` on `requestId === activeExportIdRef.current && latestRevisionRef.current === startedRevision`.
    - Return `{ status: "completed", url } | { status: "stale" }` so `KeychainBuilder` only tracks `keychain_export: success` when `status === "completed"`.
- **Alternative rejected:** Keeping `"Xuất PNG"` disabled when blocked (forces users to hunt for what is missing), or leaving `status` stuck in `"pending"` until stale revision `A` finishes.

### 5. Analytics & Privacy Hygiene (UX08)
- **Choice:** Keep `utils/keychainAnalytics.ts` allowlist unchanged (`ring_id`, `shape_type`, `acrylic_id`, `print_sides`, `mode`, `variant`, `scale`, `result`). Emit zero `keychain_image_upload` / `keychain_export` events during local sample activation or stale discarded exports. Verify GA4 + Umami non-duplication and tracker-blocked resilience via `keychain-privacy.test.mjs`.

### 6. Smooth Die-Cut SDF Geometry & 2D/3D Registration (UX03, UX04)
- **Choice:** Replace pixelated boundary tracing in `components/keychain-builder/geometry/dieCut.ts` with a 2D Euclidean signed distance field (`computeSignedDistanceField`), Gaussian smoothing, smooth-min fillet joining the 10 mm legacy ear (keeping the 4 mm hole), Marching Squares sub-pixel contour extraction, and a C1 closed midpoint quadratic Bézier SVG path (`borderMm` mapped proportionally from `cutBorderPx * 0.1`, 0..8 mm).
  - Return both `artBoundsMm` (tight opaque artwork bounds in mm, used as transform pivot) and `imageBoundsMm` (full uncropped source image bounds mapped 1:1 from `(minX, minY, sourceWidth, sourceHeight)` onto `artBoundsMm`) through `dieCutFrameSvg`.
  - In `render2d.ts`, render front/mirror-front/through-acrylic die-cut faces using `imageBoundsMm` so uncropped transparent PNGs (including the local demo sample and `"Dùng ảnh gốc"`) align 1:1 with the traced cutline without shrinking or shifting; render `backMode === "custom"` in die-cut mode using `cover` (`Math.max`) scaling over `artBoundsMm` so custom back artwork covers the printable footprint cleanly.
  - Fix `bodyBelowHole` and pass `{ isTexture: true }` from `render3dTexture.ts` (zero canvas inset) so 3D face textures match the extruded mesh UVs accurately.

### 7. Build/Typecheck Hygiene (`tsconfig.json`)
- **Choice:** Add `"openspec"` to `tsconfig.json` `exclude` (1-line reversible change) so `pnpm exec tsc --noEmit` ignores research `.ts` files under `openspec/idea/`.

## Risks / Trade-offs

- **[Structural assertions in `keychain-render.test.mjs` and outdated `scripts/test-keychain-browser.mjs`]** → `keychain-render.test.mjs` checks `PreviewToolbar`, `keychain-preview-header`, and `60vh` mobile height (which we preserve), while `scripts/test-keychain-browser.mjs` still contains outdated pre-Phase-10 selectors (`"Chỉnh riêng ảnh mặt sau"`, old 5-panel `h6` order, and flat 44px checks against `PreviewToolbar`). Mitigation: Preserve toolbar/header/60vh contracts, add behavioral unit tests in `keychain-ux-helpers.test.mjs`, and clean up `scripts/test-keychain-browser.mjs` to match the Phase 1 DOM and primary-target rules.
- **[Mobile Bottom Sheet + soft keyboard / small viewport]** → On `360×800` when the numeric `Cut border` input focuses inside the Bottom Sheet, the OS keyboard may shrink the viewport. Mitigation: Cap Bottom Sheet height at `maxHeight: "48vh"` with internal `overflowY: "auto"` and keep the `Đóng` header sticky inside the sheet.
- **[Owned demo sample asset readiness]** → Task 1.2 depends on placing the user-generated `public/keychain/samples/inut-demo-sample.png` (single connected silhouette, transparent PNG, ≥512px, `< 300 KB`). Mitigation: Verify dimensions, alpha, single-island die-cut compatibility, and `check-asset-routing.mjs` before wiring UI.
- **[Physical mobile device QA vs desktop Chrome emulation]** → Automated checks run in desktop Chrome responsive emulation and do not prove physical iOS Safari / Android Chrome GPU/memory behavior. Mitigation: Keep real-device QA and qualitative 5-artist/3-sales testing explicitly in `Workflow follow-up` outside automated code tasks, and report emulated vs physical coverage honestly.

## Migration Plan & Rollback Strategy

- **Migration:** None. Zero database, Sanity schema, API route, or snapshot format migrations. Existing `?design=<id>` links hydrate identically.
- **Rollout:** Implement behind a single focused PR after owner scope approval. Run all focused `keychain-*.test.mjs` suites, `pnpm test:unit`, `pnpm lint`, `pnpm exec tsc --noEmit`, `node scripts/migration/check-asset-routing.mjs`, `pnpm build:vinext`, and the updated Phase 1 browser smoke test (`360×800`, `390×844`, `1024×768`, `1440×900`).
- **Rollback:** Revert the single PR (client-side UI/hook changes + `public/keychain/samples/inut-demo-sample.png` + 1-line `tsconfig.json` exclude). Zero broken `?design=<id>` links or data loss.

## Confirmed Owner Decisions

- **Phase order:** Complete Phase 1 (`improve-keychain-first-preview`) before Phase 2A-V (`improve-keychain-3d-visual-fidelity`).
- **Local sample (UX01):** Owned high-res transparent PNG at `public/keychain/samples/inut-demo-sample.png` (supplied by owner), full 2D/3D/die-cut previewable, preview-only (zero Sanity uploads, excluded from real-artwork funnel metrics).
- **Transparency guidance (UX03):** Keep existing `removeSolidBackground` in die-cut mode; add non-blocking Vietnamese text guidance only (no new manual removal button, no AI model).
- **Mobile layout (UX04, UX07):** Keep `60vh` preview + compact `PreviewToolbar` (`32px`) & 2D/3D header (`28px`); remove fixed mobile sticky footer (scroll naturally to export); use Bottom Sheet (`≤48vh`, subtle backdrop, focus-restoring `Đóng` button) per control group with `≥44×44px` primary targets.
- **Export UX (UX05, UX06):** 1-line inline blocker above `"Xuất PNG"` + keep button clickable to jump directly to remediation; fix `useExportDesign.ts` revision race + stuck-pending + stale analytics.
- **3D fallback & tests:** Add runtime `webglcontextlost` listener in `Preview3D.tsx`; split deep logic tests into Node unit tests and simplify `scripts/test-keychain-browser.mjs` into a pragmatic smoke check; keep 5-artist/3-sales testing in follow-up.
- **Typecheck hygiene:** Add `"openspec"` to `tsconfig.json` `exclude`.
