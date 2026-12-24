# Proposal

## Why

Phase 4 (`add-keychain-technical-inspection-draft`, commit `4f20814`) gave INUT sales and technical staff draft millimeter measurements, source effective DPI, alpha-accurate draft white-mask analysis, isolated 2D overlays, and a 12-code non-blocking technical preflight engine against `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT` (`draft-v1`, `unapproved-draft`, `B01–B13` unresolved). However, workshop operators still cannot test importing a real structured manufacturing package into their UV RIP and laser-cutting software without manual file assembly, and any premature export feature risks confusing regular customers or overstating factory sign-off before Phase 6 physical validation.

Phase 5 (`add-keychain-internal-workshop-pilot-export`) solves this by adding a **100% browser-local, self-verified, explicitly unapproved Internal Workshop Pilot Package Export (`INTERNAL_DRAFT_ONLY` ZIP)** gated behind `?pilot=1` inside the Phase 4 technical inspection panel. It produces a clean millimeter cutline SVG, origin-registered 300 DPI print and white-mask PNGs, the existing Phase 3 customer proof reference, a SHA-256 `manifest.json` embedding Phase 4 preflight output, and a Vietnamese `readme.txt` — while keeping customer flows, frozen Phase 1–4 contracts, server uploads, CMS snapshots, and analytics completely untouched.

## What Changes

- **Internal-only two-layer UI isolation (`?pilot=1` + `TechnicalInspectionPanel` + separate `InternalPilotExportDialog`):**
  - Default customer routes (`/builder/keychain`, `/builder/keychain?design=<id>`) display zero pilot export controls or wording in Panel `05`, mobile export controls, toolbars, or the `"Kỹ thuật (nháp)"` inspection panel.
  - Visiting `/builder/keychain?pilot=1` (compatible alongside `?design=<id>` and `?legacy3d=1`) surfaces a compact internal pilot export section inside `TechnicalInspectionPanel` (desktop collapsible panel and mobile `<= 48vh` Bottom Sheet) that opens a dedicated `InternalPilotExportDialog` displaying explicit `INTERNAL_DRAFT_ONLY — CHƯA DUYỆT XƯỞNG` warnings, file inventory, eligibility blockers/warnings, active A/B variant label, and accessible `>= 44×44` CSS px actions.
- **Separate pure pilot eligibility policy (`evaluatePilotExportEligibility`):**
  - Reuses Phase 4's `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT`, dimensions, effective DPI, white-mask analysis, and 12-code preflight without modifying Phase 4 severities or `getExportBlocker`.
  - Hard-blocks pilot ZIP generation (no bypass checkbox) on `DEMO_SAMPLE_ACTIVE`, `ART_MISSING` (front or required `backCustom`), `GEOMETRY_PENDING`, `CONTOUR_DEGENERATE`, `SOURCE_DPI_LOW` at error severity (`< 150 DPI`), `WHITE_MASK_EMPTY`, and runtime decode/memory failures.
  - Allows internal pilot generation with visible Vietnamese warning summaries and complete `manifest.json` / `readme.txt` reporting for unresolved draft/informational codes (`PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `BACK_ORIENTATION_UNCONFIRMED`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `ART_OPAQUE_DIECUT`, `SOURCE_DPI_LOW` warning `150–249 DPI`).
  - Customer preview, 6 showcase PNG variants (`ExportDialog`), dual-face customer proof (`CustomerProofDialog`), `?design=<id>` share links, A/B comparison, and cart/order flows (`inut-lighters-cart`) remain completely unblocked and unchanged.
- **Flat, sanitized millimeter laser vector (`cut/cutline.svg`):**
  - Generates flat physical `mm` SVG (`width="<W>mm" height="<H>mm" viewBox="0 0 <W> <H>"`, origin `(0, 0)`, zero nested `transform` attributes) with separate `<g id="cut-outer">` and `<g id="cut-hole">` (`Ø4 mm`, `r="2"`).
  - Prevents double-cut holes on `die-cut` by using `frame.printPath` (`geometry.outerPath`, outer contour only) instead of `frame.cutPath` (`holeAlreadyInPath: true`), and normalizes all 18 `public/keychain/frames/frame-*.svg` shapes from their non-zero `viewBox` origins into exact `mm` coordinates.
  - Applies neutral draft styling (`fill="none" stroke="#000000" stroke-width="0.1"`, explicitly documented as pending `B08` with no kerf compensation) and strict XML/security sanitization (no scripts, external URLs, embedded images, CSS, fonts, text, filters, hardware, or UI overlays).
- **Origin-registered 300 DPI print and white-mask PNGs (`print/*.png`):**
  - Renders edge-to-edge onto a single physical coordinate frame matching `cut/cutline.svg` (`pixelWidth = Math.round(W_mm * 300 / 25.4)`, `pixelHeight = Math.round(H_mm * 300 / 25.4)`, hard memory cap `<= 2048 px` / `<= 4,194,304 px`, `pHYs` 300 DPI metadata chunk written, buffers released in `finally`).
  - Contains artwork/mask pixels only — zero acrylic tint backdrop, ring hardware, shadows, cut outline stroke, watermarks, or UI overlays — and excludes the `Ø4 mm` hole cleanly.
  - Handles all five `backMode` values honestly: always emits `print/front.png` and `print/white-mask.png` (solid fill inside cutline minus hole for `backMode: "white"`, alpha-based `#ffffff` opaque on transparent `alpha = 0` otherwise); emits `print/back.png` only for true two-sided print modes (`mirror-front`, `custom`); emits `print/white-mask-back.png` only when `acrylicId === "clear" && backMode === "custom"`.
- **Reused customer proof reference (`preview/proof.png`), SHA-256 `manifest.json`, and Vietnamese `readme.txt`:**
  - Reuses `renderCustomerProofPng` from Phase 3 unchanged (`0` diff on `renderProof.ts` and `proofMetadata.ts`) as `preview/proof.png` (`role: "reference-proof"`, never a RIP print layer).
  - Emits `manifest.json` (`schemaVersion: 1`, `format: "inut-keychain-workshop-pilot"`, `releaseStatus: "INTERNAL_DRAFT_ONLY"`, `approval: "unapproved-draft"`, `operatorReviewRequired: true`, `unresolvedBlockers: ["B01".."B13"]`) keeping `printableBoundsMm` distinct from `placedFaceBoundsMm`, embedding Phase 4 preflight results, and listing sorted non-manifest `files[]` with exact `bytes` and SHA-256 digests (Web Crypto + tested pure-TS FIPS 180-4 fallback; no circular self-hash).
  - Emits concise UTF-8 Vietnamese `readme.txt` summarizing `INTERNAL_DRAFT_ONLY`, dimensions, file roles, and B01–B13 RIP/laser import checks with zero PII, original filenames, pricing, MOQ, delivery promises, or factory-ready claims.
- **Zero-dependency lazy ZIP codec, Self-Verification Gate, and frozen-revision cancellation:**
  - Pure TypeScript PKWARE `STORE` (method `0`) + IEEE CRC-32 ZIP writer and round-trip reader (`0` new dependencies, deterministic DOS timestamps, UTF-8 names) loaded lazily via dynamic `import()` so initial `/builder/keychain` 2D load downloads `0 KB` of pilot export code.
  - Programmatic Self-Verification Gate re-reads the final `Uint8Array` ZIP before enabling or initiating download (EOCD/central/local records, exact sorted entry set, zero duplicate/empty/traversal paths, CRC-32, PNG signature + `IHDR` + `pHYs` dimension match, `preview/proof.png` `1600×1080`, SVG XML/structure/security allowlist, `manifest.json` schema/status/B01–B13/forbidden-claim checks, and recomputed SHA-256 for every listed entry).
  - Freezes an immutable revision snapshot at trigger time and guards every async boundary and final download with `(requestId, designRevision, geometryRevision, activeVariantId)` plus explicit `"Hủy"` cancellation and automatic invalidation on edits, dialog close, or A/B variant switching.
- **Explicit non-goals (deferred to Phase 6 or separate owner-approved changes):**
  - No physical factory sign-off, no `approval: "approved"` profile, no closing of `B01–B13`, and no public `"Sẵn sàng in"` / `"Đạt chuẩn máy cắt"` claims.
  - No changes to `earRadiusMm = 5` or `public/keychain/frames/*`, no PSD (R16), DXF, gloss mask, full-bleed auto-extend (R15), server-side ZIP storage/uploads, AI cutout/ONNX, pricing/MOQ/checkout/accounts, analytics event additions, or Cloudflare deployment.

## Capabilities

### New Capabilities

- *(None — all new requirements extend the existing `keychain-preview-experience` capability without duplicating Phase 1–4 requirements or altering media/CMS contracts.)*

### Modified Capabilities

- `keychain-preview-experience`: Add internal-only (`?pilot=1`) workshop pilot ZIP export (`INTERNAL_DRAFT_ONLY`), flat `mm` cutline SVG + origin-registered 300 DPI print/white-mask PNG + reused proof + SHA-256 manifest/readme generation, separate pilot eligibility gating, zero-dependency lazy ZIP self-verification, frozen-revision cancellation, and accessible desktop/mobile ergonomics with real Chromium ZIP extraction visual QA.

## Impact

- **New modules (lazy-loaded pilot export domain & UI):**
  - `components/keychain-builder/pilot/types.ts` — typed frozen snapshot, eligibility, manifest v1, and verification contracts.
  - `components/keychain-builder/pilot/eligibility.ts` — pure `evaluatePilotExportEligibility` decoupled from `getExportBlocker` and Phase 4 preflight severities.
  - `components/keychain-builder/pilot/cutlineSvg.ts` — pure flat `mm` SVG serializer & security validator (`die-cut` `frame.printPath` + 18 `frame-*.svg` coordinate normalization).
  - `components/keychain-builder/pilot/printLayers.ts` — pure coordinate mapping, PNG `IHDR`/`pHYs` parser & `pHYs` chunk writer, and offscreen 2D `print/*.png` + `white-mask*.png` renderer with memory cap and `finally` cleanup.
  - `components/keychain-builder/pilot/sha256.ts` — Web Crypto SHA-256 with tested pure-TS FIPS 180-4 fallback.
  - `components/keychain-builder/pilot/zipCodec.ts` — zero-dependency PKWARE `STORE` + IEEE CRC-32 writer and round-trip reader/validator.
  - `components/keychain-builder/pilot/manifest.ts` — `manifest.json` v1 + Vietnamese `readme.txt` builders and safe ASCII filename generator.
  - `components/keychain-builder/pilot/buildPilotPackage.ts` — frozen-snapshot orchestrator (reusing `renderCustomerProofPng`) + programmatic Self-Verification Gate (`verifyPilotZipArchive`).
  - `components/keychain-builder/pilot/InternalPilotExportDialog.tsx` — dedicated accessible MUI dialog (lazy-loaded only when `?pilot=1` is active) with `INTERNAL_DRAFT_ONLY` warning, eligibility list, cancelable build, verified summary, and local download.
- **Minimal scoped integration edits:**
  - `components/keychain-builder/inspection/TechnicalInspectionPanel.tsx` — optional pilot export entry slot rendered strictly when `pilotModeEnabled === true`.
  - `components/keychain-builder/controls/VariantCompareBar.tsx` — subtle `?pilot=1` indicator on the existing `"Kỹ thuật (nháp)"` toggle label/badge only when pilot mode is active (unchanged on normal customer URLs).
  - `components/keychain-builder/KeychainBuilder.tsx` — SSR-safe `?pilot=1` query detection (preserving `?design=<id>` and `?legacy3d=1`), lazy dialog mounting, and revision/variant-guarded frozen snapshot assembly.
- **New & updated verification:**
  - `scripts/tests/keychain-pilot-export.test.mjs` — comprehensive Node unit suite covering eligibility, flat `mm` SVG (all 18 frames + die-cut non-duplicate hole + sanitization), `mm ↔ px` registration, `pHYs`/`IHDR`, SHA-256 NIST vectors, ZIP writer/reader/CRC-32/traversal/tampering, manifest/readme forbidden-claim & PII guards, frozen-revision cancellation, and customer export non-blocking isolation.
  - `scripts/test-keychain-browser.mjs` (plus Phase 5 Chromium QA capture & real ZIP unzip contact-sheet verification).
- **Frozen files & systems preserved with zero diff:**
  - `components/keychain-builder/types.ts`, `utils/keychain/requestFingerprint.ts`, `utils/keychain/snapshotConfig.ts`, `api-client/keychain.ts`, `data/keychain/catalog.ts`, `data/keychain/workshopProfiles.ts`, `components/keychain-builder/render/renderPng.ts`, `components/keychain-builder/render/renderProof.ts`, `components/keychain-builder/render/proofMetadata.ts`, `components/keychain-builder/CustomerProofDialog.tsx`, `components/keychain-builder/ExportDialog.tsx`, `components/keychain-builder/geometry/dieCut.ts`, `components/keychain-builder/inspection/preflight.ts`, `public/keychain/frames/*`, `public/keychain/3d/*`, `utils/keychainAnalytics.ts`, `store/` (`inut-lighters-cart`), `package.json` (`0` new dependencies).
