# Proposal

## Why

At HEAD (`42b00daff629d811ab4cd1de65b3892f1110c9de`), the keychain builder (`/builder/keychain`) already has reliable deferred uploads, canonical snapshots, 2D/3D previews, and 44 passing unit tests, but a first-time guest on mobile or desktop still faces concrete UX and runtime blockers before they can export a shareable PNG with their own artwork:
- **Hidden primary entry & cramped mobile ergonomics (UX01, UX04, UX07):** Opening `/builder/keychain` shows an empty heart frame with no primary `"Chọn ảnh của bạn"` or local labeled `"Thử mẫu"` action on the stage; image upload is an `↑` icon buried in Panel 02 below Panel 01 (18 frames, 10 rings, 8 sizes), and the fixed mobile sticky export footer consumes viewport height while all 5 expanded panels force long scrolling away from the preview.
- **Incomplete input & guidance (UX02, UX03):** Only `<input type="file">` exists (no drag-and-drop, clipboard paste, multi-file notice, or transparent-PNG vs opaque-image guidance).
- **Incomplete 3D context-loss fallback (UX04):** `Preview3D.tsx` checks `gl.getContext()` on initial creation, but lacks a runtime `webglcontextlost` listener to recover cleanly back to 2D when a browser/mobile GPU resets the WebGL context.
- **Export clarity, blocked-state UX & late-response race (UX05, UX06):** `ExportDialog.tsx` omits which face (`Mặt trước`/`Mặt sau`) is exported, lacks pre-export save/share-link disclosure, and lacks a manual copy fallback when clipboard API is unavailable; the `"Xuất PNG"` button is silently disabled without telling the user why or guiding them to fix it; and `useExportDesign.ts` does not guard against late-arriving async responses or stuck `"pending"` status when `configRevision` advances while an export is in flight.
- **Phase 1 exit gate:** Following the UX-first roadmap (`INUT-Keychain-Builder-UX-to-Production-v2.md` §6), Phase 1 (`UX01–UX08`) must be closed and verified before advancing to later 3D visual fidelity or production phases.

## What Changes

- **Guest-first entry & high-res local sample (UX01):** Add an empty-stage overlay/action bar with primary `"Chọn ảnh của bạn"` and secondary `"Thử mẫu"` loading an owned high-resolution transparent PNG sample (`public/keychain/samples/inut-demo-sample.png`, ≥512px, single connected silhouette) flagged with transient `isDemoSample` state. The sample supports full 2D, 3D, pan/zoom, and die-cut previewing while structurally blocking server upload/snapshot saving until the user chooses their own artwork; `?design=<id>` hydration and valid user image selection bypass/replace the sample.
- **Unified multi-modal image input (UX02):** Route file picker, drag-and-drop, and targeted clipboard paste (only when focus is outside editable inputs and no modal dialog is open) through unified validation (`inputSelection.ts` → `validateAndRegisterLocalImage`). Reject multi-file inputs with `"Mỗi lần chọn một ảnh cho mặt này."` without overwriting valid artwork, and display a clear target-face confirmation toast when pasting while viewing a non-custom back face.
- **Background-aware guidance (UX03):** Detect image transparency directly on the decoded image inside `validateAndRegisterLocalImage` (zero extra decode pass) and show non-blocking Vietnamese guidance (transparent PNG suits `"Cắt theo ảnh"`; opaque image keeps its background in a frame or can try `"Cắt theo ảnh"` when using a solid black/white background). Keep existing `removeSolidBackground` behavior unchanged, without adding a new manual removal button or enabling `@imgly/background-removal`.
- **Action-first desktop hierarchy, mobile Bottom Sheet & no sticky footer (UX04, UX07):**
  - **Desktop (`md+`):** Keep the 2-column split and move **`01 Ảnh mặt trước`** above **`02 Hình dáng & móc`**.
  - **Mobile (`xs`):** Keep the `60vh` preview stage and compact `PreviewToolbar` (`32×32px`) / `keychain-preview-header` (`28px`) to preserve canvas area; **remove the `position: fixed` sticky export footer** so users have more viewing room and scroll naturally to export; place a 4-button group launcher (`Ảnh · Dáng & móc · Mặt sau · Chất liệu`, `≥44×44 CSS px`) directly below the preview opening a Bottom Sheet (`maxHeight: ~48vh`, subtle backdrop so preview updates visibly above, explicit `Đóng` button restoring focus to the triggering group button), with the Export section naturally positioned below.
  - **3D resilience:** Add a runtime `webglcontextlost` listener (with cleanup) in `Preview3D.tsx` to surface the 2D fallback cleanly while preserving face, artwork, and transforms.
- **Actionable export flow, dialog transparency & revision safety (UX05, UX06):**
  - Display a compact 1-line Vietnamese blocker/readiness status directly above `"Xuất PNG"` when not ready, and keep `"Xuất PNG"` clickable to guide and jump/focus directly to the missing control (trigger front picker, open `Mặt sau` Bottom Sheet / scroll panel, or surface die-cut/processing status).
  - Update `ExportDialog.tsx` with active face (`Mặt trước` / `Mặt sau`), plain scope labels (`Kèm khoen (móc khóa đầy đủ)` / `Chỉ miếng mica`), scale preset, pre-confirmation storage/share-link disclosure, simulation disclaimer, and a read-only selectable link fallback when `navigator.clipboard` fails or is unavailable.
  - Guard `useExportDesign.ts` with `latestRevisionRef` + `activeExportIdRef` so advancing `configRevision` immediately clears `"pending"` for the new revision, discards stale download/link/error commits from revision `A`, and signals stale completion so `KeychainBuilder` never emits a false `keychain_export: success` analytics event.
- **Smooth die-cut silhouette & accurate 2D/3D texture registration (UX03, UX04):** Upgrade `dieCut.ts` to an exact 2D Euclidean SDF + Gaussian smoothing + smooth-min fillet + Marching Squares + closed quadratic Bézier contour (`borderMm = cutBorderPx * 0.1`, keeping 4 mm hole and 10 mm legacy ear), pass `artBoundsMm` and `imageBoundsMm` via `frameSvg.ts` so both tightly cropped and uncropped transparent PNGs (including the local demo sample and `"Dùng ảnh gốc"`) register 1:1 inside the cut contour while custom-back die-cut artwork uses `cover` scaling, and fix `render2d.ts` / `render3dTexture.ts` texture inset alignment (`isTexture: true`).
- **Clean measurement, build hygiene & test alignment (UX08):** Exclude demo sample interactions from real-artwork upload/export funnel events, preserve existing GA4 + Umami non-PII allowlist (`utils/keychainAnalytics.ts`), avoid eager 3D/AI downloads on initial 2D entry, add `"openspec"` to `tsconfig.json` `exclude` so `pnpm exec tsc --noEmit` ignores research `.ts` files under `openspec/idea/`, and update `scripts/test-keychain-browser.mjs` into a pragmatic Phase 1 smoke suite alongside focused Node unit tests.

### Non-Goals & Deferred Roadmap

- **Deferred to Phase 2A-V (`improve-keychain-3d-visual-fidelity`, queued next):** 3D PBR materials, GLB hardware meshes, and HDRI environment lighting.
- **Deferred to Phase 2A-I / 2B:** Stage backdrops, camera presets, pendulum swing / procedural ball-chain physics, A/B variant comparison.
- **Deferred to Phase 3–6:** Dual-face composite customer proof sheet, workshop mm/lug/hole/white-mask/mirror technical engine (B01–B13, including 10 mm legacy ear vs 8 mm SOP reconciliation), preflight gating, ZIP/SVG/PSD production export.
- **Out of scope:** New API routes, Sanity schema mutations, snapshot format changes, new manual background-removal UI, checkout/pricing/quotes, accounts, or enabling `@imgly/background-removal` / ONNX models.

## Capabilities

### New Capabilities

- `keychain-preview-experience`: Defines the guest-first artwork-to-PNG preview journey on `/builder/keychain`, covering empty-state entry and full-preview local sample isolation (UX01), unified picker/drop/paste validation with target-face clarity (UX02), non-destructive transparency guidance (UX03), desktop/mobile Bottom Sheet hierarchy without a fixed mobile sticky footer and resilient 3D `webglcontextlost` fallback (UX04, UX07), actionable export blockers, dialog disclosure, and revision-safe async state handling (UX05, UX06), and non-PII funnel hygiene (UX08).

### Modified Capabilities

<!-- None. Existing `keychain-media-uploads` and `keychain-snapshot-cms` requirements remain unchanged and act as regression invariants. -->

## Impact

- **Affected UI & Hooks:**
  - `components/keychain-builder/KeychainBuilder.tsx` (desktop panel order, mobile Bottom Sheet group launchers, removal of fixed mobile sticky footer, `isDemoSample` state, actionable export blocker routing, drop/paste orchestration)
  - `components/keychain-builder/controls/ImageUpload.tsx` and `components/keychain-builder/controls/BackControls.tsx` (picker + drop zone + multi-file validation + transparency guidance hint)
  - `components/keychain-builder/ExportDialog.tsx` (active face badge, plain scope labels, save/link disclosure, simulation disclaimer, manual copy fallback)
  - `components/keychain-builder/hooks/useExportDesign.ts` (revision + active-request guard clearing stuck pending state and preventing stale download/link/analytics)
  - `components/keychain-builder/preview/Preview2D.tsx` (empty-stage `"Chọn ảnh của bạn"` / `"Thử mẫu"` affordances)
  - `components/keychain-builder/preview/Preview3D.tsx` (runtime `webglcontextlost` listener + cleanup)
- **Affected Utilities, Assets & Config:**
  - `components/keychain-builder/geometry/dieCut.ts` and `components/keychain-builder/geometry/frameSvg.ts` (smooth SDF/Bézier die-cut outline with `artBoundsMm` and `imageBoundsMm`)
  - `components/keychain-builder/render/render2d.ts` and `components/keychain-builder/render/render3dTexture.ts` (1:1 `imageBoundsMm` front registration, `cover` fit for custom-back die-cut, `isTexture` inset alignment, clear-acrylic die-cut rim stroke)
  - `components/keychain-builder/image/inputSelection.ts` (new pure helper for picker/drop/paste normalization, multi-file rejection, editable/dialog guard, target-face resolution, and export blocker mapping)
  - `components/keychain-builder/image/deferredUpload.ts` (lightweight alpha classification on decoded image inside `validateAndRegisterLocalImage`)
  - `public/keychain/samples/inut-demo-sample.png` (owned high-resolution transparent PNG sample, ≥512px, single silhouette)
  - `utils/keychainAnalytics.ts` (preserve allowlist; ensure demo sample and stale aborted exports do not emit real-artwork events)
  - `tsconfig.json` (exclude `"openspec"` so `tsc --noEmit` ignores research reference files)
- **Affected Tests:**
  - `scripts/tests/keychain-ux-helpers.test.mjs` (new client helper unit test suite)
  - `scripts/tests/keychain-render.test.mjs`, `scripts/tests/keychain-api.test.mjs`, `scripts/tests/keychain-privacy.test.mjs`
  - `scripts/test-keychain-browser.mjs` (cleaned up into a pragmatic Phase 1 smoke check)
- **Unchanged Contracts:**
  - Route `/builder/keychain`, `?design=<id>` snapshot hydration, `keychain-media-uploads` deferred upload lifecycle, `keychain-snapshot-cms` canonical schema, 6 PNG scope/scale variants, 2D/3D geometry units (`sizeCm`, 4 mm hole, 10 mm legacy die-cut ear), and `NEXT_PUBLIC_KEYCHAIN_BACKGROUND_REMOVAL_ENABLED=false`.
- **Dependencies:** Zero new npm packages.
