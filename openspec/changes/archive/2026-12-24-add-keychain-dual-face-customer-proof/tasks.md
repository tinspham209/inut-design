# Tasks

## 1. Pure Customer Proof Metadata & Layout Helpers

- [x] 1.1 Create `components/keychain-builder/render/proofMetadata.ts` to build truthful Vietnamese proof metadata from `KeychainConfig` and `data/keychain/catalog.ts` (active A/B variant label when present, frame/die-cut shape, `sizeCm` explicitly labeled `tham khảo, chưa chốt chuẩn thành phẩm B02`, acrylic color + thickness, ring labeled `minh họa`, all 5 `backMode` Vietnamese labels, local reference/timestamp, `INUT Design · Bản duyệt mẫu 2 mặt` header, and `ẢNH MÔ PHỎNG TRAO ĐỔI MẪU — KHÔNG DÙNG LÀM FILE IN / CẮT MÁY` disclaimer, with zero pricing, MOQ, access URLs, or PII). Verify with unit tests in `scripts/tests/keychain-customer-proof.test.mjs` covering all 5 `backMode` values, B02-honest `sizeCm` labeling, and PII/price/MOQ exclusion.
- [x] 1.2 Add unit tests in `scripts/tests/keychain-customer-proof.test.mjs` verifying proof canvas geometry/scale invariants (front and back panels share identical scale, zero mutation of `KeychainConfig` v1, unchanged 6 showcase PNG `renderShowcasePng` options, and revision/requestId cancellation guard discarding stale async proof results). Verify by running `node --test scripts/tests/keychain-customer-proof.test.mjs`.

## 2. Offscreen 2D Proof Renderer & Preview Modal

- [x] 2.1 Implement `components/keychain-builder/render/renderProof.ts` using offscreen 2D `<canvas>` + `renderKeychain2d` (zero WebGL dependency) to render a `1600×1080` PNG on `#eef1f5` light neutral stage with front and back views side by side at identical scale (including `ring-01` connectors and catalog ring PNGs), INUT header, simulation disclaimer outside the artwork (no watermark over artwork), and readable specification block. Verify `pnpm exec tsc --noEmit` passes and rendered proof PNGs are inspectable at both full size and `360px` chat width.
- [x] 2.2 Create `components/keychain-builder/CustomerProofDialog.tsx` displaying the active A/B variant badge when comparing, `gridTemplateRows: "minmax(0, 1fr)"` / `minHeight: 0` uncropped proof preview, local-only & simulation disclosures, revision-safe async preview loading/error/retry states, and `>= 44×44` CSS px mobile touch targets. Verify with `pnpm exec tsc --noEmit` and `pnpm lint`.

## 3. KeychainBuilder Integration, Blockers, Active-Variant Isolation & Analytics

- [x] 3.1 Wire `"Tải bản duyệt 2 mặt"` into Panel `05 · Xuất file` (desktop) and the natural document-flow export area (mobile) in `components/keychain-builder/KeychainBuilder.tsx`, preserving the 5-panel desktop order, `60vh` mobile preview, `<= 48vh` Bottom Sheet, and absence of a fixed sticky footer. Enforce `exportBlocker` (blocking `isDemoSample`, missing front, missing `backCustom`, and pending die-cut with direct remediation routing), bind preview/download to `designRevision` + `requestId`, isolate to the active A/B variant (`0` uploads and `0` snapshot writes), and emit `trackKeychainAction("keychain_export", { variant: "customer-proof", result })` only after real-artwork downloads. Verify `scripts/tests/keychain-privacy.test.mjs` and `scripts/tests/keychain-variant-comparison.test.mjs` pass.

## 4. Phase 2B Carry-over Polish (`P3-1` & `P3-2`)

- [x] 4.1 (`P3-1`) Refactor `components/keychain-builder/preview/BallChainModel3D.tsx` to create and dispose `SphereGeometry`, `CylinderGeometry`, `CapsuleGeometry`, and `MeshStandardMaterial` inside `useEffect` (React Strict Mode-safe) and use a fixed max `InstancedMesh` capacity updating `.count` per layout. Verify `node --test scripts/tests/keychain-3d-hardware.test.mjs` and `pnpm exec tsc --noEmit` pass with `0` asset changes in `public/keychain/3d/`.
- [x] 4.2 (`P3-2`) Update header metadata and §4 heading in `docs/keychain-3d-asset-provenance.md` to align with Phase 2A-V + Phase 2B (`src/device/chain.ts`). Verify `node scripts/migration/check-asset-routing.mjs` and `docs/keychain-3d-asset-provenance.md` consistency.

## 5. End-to-End Verification & Real Browser Visual QA

- [x] 5.1 Run full static, unit, and build gates: `node --test scripts/tests/keychain-*.test.mjs`, `pnpm test:unit`, `pnpm exec tsc --noEmit`, `pnpm lint`, `node scripts/migration/check-asset-routing.mjs`, and `pnpm build:vinext`. Verify all pass with `0` errors.
- [x] 5.2 Extend/run `scripts/test-keychain-browser.mjs` and capture real Chromium screenshots + actual exported Customer Proof PNG files in `test-results/keychain-loop/add-keychain-dual-face-customer-proof/screenshots/` across desktop (`1440×900`, `1024×768`) and mobile (`390×844`, `360×800`), covering: Panel 05 & mobile export area, demo-sample blocker routing, proof modal with A/B active variant, actual downloaded proof PNGs (`custom` asymmetric back, `through-acrylic`, `mirror-front`, `material` opaque `5 mm`, `ring-06` ball-chain), `0` network uploads during proof preview/download, `360px` chat-width readability check, and 2D/3D regression (`?legacy3d=1` included). Measure and record actual proof PNG byte sizes and open every screenshot directly for visual verification.

## Workflow follow-up

- Sync `openspec/changes/add-keychain-dual-face-customer-proof/specs/keychain-preview-experience/spec.md` to `openspec/specs/keychain-preview-experience/spec.md`, archive the change after independent review `VERDICT: PASS`, restore any build side-effects (`public/search-index.json`, `tsconfig.tsbuildinfo`), and commit/push without deploying to Cloudflare.
