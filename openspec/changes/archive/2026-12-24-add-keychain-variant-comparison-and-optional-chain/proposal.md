# Proposal

## Why

Artists and INUT sales frequently compare two configuration options for the same artwork—such as clear vs. opaque acrylic, silver split-ring vs. gold hardware vs. ball-chain, frame vs. die-cut, or 3 mm vs. 5 mm thickness—before confirming a single showcase PNG and share link, yet `/builder/keychain` currently holds only a single mutable draft and forces manual re-configuration to compare alternatives. Additionally, catalog ring `ring-06` depicts a silver ball-chain with a barrel clasp (`public/keychain/rings/ring-06.png`) but still renders as a flat 2D sprite billboard in enhanced 3D preview instead of physically lit 3D hardware.

## What Changes

- **Session-only A/B variant comparison (up to 2 variants — Variant A & Variant B):**
  - Keep single-variant default (`Phương án A`) on initial load and `?design=<id>` hydration so first-time onboarding and legacy share links remain unchanged.
  - Allow cloning the active configuration into `Phương án B` (`deep-clone` of `KeychainConfig` plus per-variant `isDemoSample` and `frontAlphaKind`) with independent revisions, die-cut lifecycle, and reference-safe `LocalMediaStore` blob URL release so editing or deleting Variant A never corrupts Variant B (or vice versa) while preserving upload deduplication for shared blobs.
  - Provide an independent, compact A/B switcher bar (outside `.keychain-preview-header` and outside the desktop 5-panel sidebar) with instant `A ↔ B` switching on the single shared 2D/3D stage (never mounting two WebGL `<Canvas>` instances simultaneously), shared view/backdrop/camera persistence across switches, and a lightweight `"Đối chiếu A/B"` modal displaying side-by-side static 2D renders with a structured difference summary and one-click variant selection.
  - Enforce active-variant-only export and snapshot persistence: `ExportDialog` labels the active variant when two variants exist, renders/uploads/saves **only** the active variant on confirmation (`0` uploads for the inactive variant, `0` uploads before confirmation), clears stale export links/errors on `A ↔ B` switch while preserving `SessionExportManager` fingerprint reuse, keeps local demo samples blocked from server snapshot saves, and leaves canonical `KeychainConfig` v1, fingerprints, `?design=<id>` hydration, and all six showcase PNG variants unchanged.
- **Static procedural 3D ball-chain for `ring-06` (stop-criteria driven, zero physics/rAF):**
  - Render `ring-06` in enhanced 3D preview as a static procedural instanced metallic ball-chain (`InstancedMesh` spherical beads + `InstancedMesh` wire links + `CapsuleGeometry` barrel clasp = 3 draw calls total, `0 B` new binary assets, `0` new dependencies, `0` idle animation frames) inspired by MIT-licensed `kevintngo/pocketling` (`src/device/chain.ts`).
  - Anchor the ball-chain cleanly through the Ø4 mm acrylic hole in real-world millimeters across all 18 frames × `3–10 cm` × `2–5 mm` (including `0.25 mm × 2` bevels and tall lugs) without scaling by `sizeCm`, include its vertical extent in `getDefaultCameraDistance`, reuse the instance-owned silver PBR material under the self-hosted HDRI, revert to 2D `RingPlane` under `?legacy3d=1` / `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED=false`, keep `approval: "unapproved-demo"` unchanged in `data/keychain/catalog.ts`, and document MIT attribution in `docs/keychain-3d-asset-provenance.md`.
  - Explicitly exclude dynamic Verlet/pendulum/sway physics to protect mobile FPS and `frameloop="demand"`.
- **Minor Phase 2A-I carry-over polish (L4):**
  - Align `Preview3D.tsx` orbit-hint bottom offset from `sm: 42` to `md: 42` when `isDemoSample` is active so it clears the 44 px demo badge button on `600–899px` tablets.

## Capabilities

### New Capabilities

- (None — extends the existing keychain preview experience capability.)

### Modified Capabilities

- `keychain-preview-experience`: Add session-only A/B variant comparison with reference-safe media isolation and active-variant-only export semantics, plus static procedural 3D ball-chain visualization for `ring-06` with demand-rendered fallback and license provenance.

## Impact

- **UI & State (`components/keychain-builder/`):**
  - New pure state/diff helper module(s) for A/B variant lifecycle and reference-safe blob URL tracking.
  - Updated `image/deferredUpload.ts` (reference-safe blob release helper/support preserving existing API and deduplication), `KeychainBuilder.tsx` (session A/B state, compact variant bar, `"Đối chiếu A/B"` modal, active-variant export wiring), and `ExportDialog.tsx` (optional active-variant label prop when 2 variants exist).
  - Updated `preview/hardware3d.ts` (procedural ball-chain pure layout & `getDefaultCameraDistance` support for `ring-06`), new `preview/BallChainModel3D.tsx` (or integrated procedural renderer inside `HardwareModel3D.tsx`), and 1-line breakpoint sync in `preview/Preview3D.tsx`.
- **Documentation & Provenance:**
  - `docs/keychain-3d-asset-provenance.md` updated to record `ring-06` procedural ball-chain mapping and MIT architectural attribution for `kevintngo/pocketling` (`src/device/chain.ts`).
- **Unchanged Contracts & Non-Goals:**
  - Canonical `KeychainConfig` v1, `utils/keychain/snapshotConfig.ts`, `utils/keychain/requestFingerprint.ts`, `api-client/keychain.ts`, `render/renderPng.ts` (all 6 showcase PNG variants), `data/keychain/catalog.ts` (`approval: "unapproved-demo"`), `utils/keychainAnalytics.ts` (no new analytics events, GA4 + Umami non-PII unchanged), `public/keychain/3d/*` (still only the 4 SHA-256 verified files), and cart/checkout (`inut-lighters-cart`, Sanity `_key`) remain untouched.
  - Out of scope: Phase 3 dual-face customer proof sheet, Phase 4–6 preflight/mm production packs (SVG/ZIP/PSD), multi-project libraries/accounts (`L03`), multi-part batch/nesting (`L01`), pricing/MOQ/checkout (`L02`), AI models (`L04`), physics/sway animation, new npm dependencies, and Cloudflare deployment.
