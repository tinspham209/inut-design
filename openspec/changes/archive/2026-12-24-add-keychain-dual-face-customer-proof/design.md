# Design

## Context

Phase 3 (`add-keychain-dual-face-customer-proof`) adds a dedicated local-only **Customer Proof Sheet** (`Bản duyệt mẫu 2 mặt`) to `/builder/keychain` so customers and sales can exchange a single readable dual-face image via Zalo, Facebook, or email without changing the 6 existing showcase PNG variants, `?design=<id>` snapshot flow, or canonical `KeychainConfig` v1. See `proposal.md` for motivation and `specs/keychain-preview-experience/spec.md` for observable requirements.

## Goals / Non-Goals

**Goals:**
- Provide a pure 2D offscreen proof layout & metadata builder + canvas renderer (`renderCustomerProofPng`) that outputs a crisp PNG (~`1600×1080` px on `#eef1f5` light neutral stage) with front and back views at identical scale across all 5 `backMode` values (`through-acrylic`, `mirror-front`, `custom`, `white`, opaque `material`).
- Ensure truthful, B02-honest Vietnamese specifications sourced strictly from `KeychainConfig` + `data/keychain/catalog.ts`, with non-intrusive `INUT Design · Bản duyệt mẫu 2 mặt` header and `ẢNH MÔ PHỎNG TRAO ĐỔI MẪU — KHÔNG DÙNG LÀM FILE IN / CẮT MÁY` disclaimer outside the artwork.
- Guarantee zero network uploads and zero snapshot writes during proof preview/download, enforce `exportBlocker` (including `isDemoSample` isolation), bind async preview/download to `designRevision` + `requestId`, and isolate to the active A/B variant.
- Include Phase 2B carry-over polish `P3-1` (`BallChainModel3D.tsx` Strict Mode lifecycle & fixed max `InstancedMesh` capacity) and `P3-2` (`docs/keychain-3d-asset-provenance.md` header/§4 wording sync).

**Non-Goals:**
- No automatic snapshot creation or `?design=<id>` link generation on proof download (`Xuất PNG` remains the explicit share-link flow).
- No pricing, MOQ, quantity, production/RIP claims, watermark over artwork, or PII/access-URL embedding.
- No Phase 4 technical inspection/preflight/mm-caliper profile, Phase 5 workshop ZIP/SVG/PSD export, or Cloudflare deployment.

## Decisions

### 1. Pure metadata/layout module + 2D offscreen canvas renderer
- **Decision:** Split pure proof specification formatting (`components/keychain-builder/render/proofMetadata.ts`) from canvas drawing (`components/keychain-builder/render/renderProof.ts`) so Node unit tests can exhaustively verify all 5 `backMode` labels, B02-honest `sizeCm` wording, active A/B variant label, demo/PII/price/MOQ exclusions, and zero-mutation invariants without DOM/canvas mocks.
- **Canvas & Visual Design:** Use a fixed `1600×1080` PNG (measured byte size verified in QA) on `#eef1f5` light neutral background with two crisp `#ffffff` / subtle-bordered preview cards (`Mặt trước` and `Mặt sau`) rendered via `renderKeychain2d` at identical `pxPerUnit` scale (passing `ring` and `ring-01` `connectors` when needed), plus a clean right/bottom specification panel with large high-contrast `#111217` / `#34353d` typography readable when downscaled to `320–360px` mobile chat width.
- **Alternative considered:** JPEG `0.9` on `#ffffff` — rejected because JPEG compression blurs small Vietnamese spec text when chat apps recompress the image.

### 2. Dedicated `CustomerProofDialog.tsx` triggered from Panel 05
- **Decision:** Add a secondary button `"Tải bản duyệt 2 mặt"` in Panel `05 · Xuất file` (below `"Xuất PNG"`) that uses the same `exportBlocker` guard (`handleProofButtonClick`) and opens `CustomerProofDialog.tsx` when ready. Inside the modal: display active variant badge (`Đang tạo bản duyệt: Phương án A/B`) when A/B is active, rendered 2D proof preview (`gridTemplateRows: "minmax(0, 1fr)"`, `minHeight: 0`), simulation & local-only notice, and `"Tải ảnh bản duyệt"` action (`>= 44×44` CSS px on mobile).
- **Alternative considered:** Adding a mode switch inside `ExportDialog.tsx` — rejected to avoid conflating server-persisted `?design=<id>` showcase export with zero-upload local-only customer proof, keeping both flows unambiguous.

### 3. Revision & RequestId Guard + Active-Variant Isolation
- **Decision:** Reuse the `createRevisionExportGuard` pattern inside `CustomerProofDialog` / `KeychainBuilder` so every preview render and download captures `(designRevision, activeVariantId, requestId)`. Any change to `config`, `dieCutReady`, or `activeId` (`A ↔ B`) immediately invalidates in-flight proof renders and discards stale blobs/errors.
- **Analytics:** Call `trackKeychainAction("keychain_export", { variant: "customer-proof", result: "success" | "error" })` only upon actual download completion/failure when `!isDemoSample`.

### 4. Phase 2B Carry-over Polish (`P3-1`, `P3-2`)
- **Decision (`P3-1`):** Refactor `BallChainModel3D.tsx` to allocate `SphereGeometry`, `CylinderGeometry`, `CapsuleGeometry`, and `MeshStandardMaterial` inside `useEffect` (with matching cleanup disposal) instead of `useMemo` + `useEffect` disposal, and use a fixed max capacity for `InstancedMesh` (`beads` / `links`) with `.count` updated per `layout` so `reactStrictMode: true` double-mount and `sizeCm` changes never leak or read stale `instanceMatrix` entries.
- **Decision (`P3-2`):** Update the header metadata and §4 title in `docs/keychain-3d-asset-provenance.md` to reflect Phase 2A-V + Phase 2B (`src/device/chain.ts`).

## Risks / Trade-offs

- **Large PNG file size on complex photos** → Measure actual PNG byte size across representative artworks during browser QA; keep canvas at `1600×1080` so file size stays chat-friendly (~`0.3–1.5 MB`) while remaining crisp at `320–360px` chat width.
- **Font rendering differences across headless Chromium / macOS** → Use standard system sans-serif stack (`Inter, system-ui, -apple-system, sans-serif`) with generous line-height and padding so Vietnamese diacritics never clip.
- **StrictMode double-invocation in `BallChainModel3D.tsx`** → Creating & disposing Three.js resources inside the same `useEffect` guarantees clean mount/unmount/remount cycles without touching `public/keychain/3d/*` hashes.
