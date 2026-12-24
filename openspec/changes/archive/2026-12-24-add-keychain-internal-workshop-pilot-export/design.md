# Design

## Context

See `proposal.md` for motivation and scope. At `HEAD` (`4f20814`), the builder already provides:
- Frozen canonical config & persistence contracts (`KeychainConfig` v1 in `components/keychain-builder/types.ts`, `utils/keychain/requestFingerprint.ts`, `utils/keychain/snapshotConfig.ts`, `api-client/keychain.ts`, `utils/keychainAnalytics.ts`, `data/keychain/catalog.ts`, `store/`).
- Frozen customer output renderers (`render/renderPng.ts` for 6 showcase PNGs, `render/renderProof.ts` + `render/proofMetadata.ts` for `1600×1080` local-only dual-face customer proof, `ExportDialog.tsx`, `CustomerProofDialog.tsx`).
- Phase 4 draft inspection domain (`data/keychain/workshopProfiles.ts` with `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT` `draft-v1` / `unapproved-draft` / `B01–B13`, `inspection/dimensions.ts`, `inspection/whiteMask.ts`, `inspection/preflight.ts`, `inspection/useTechnicalInspection.ts`, `inspection/TechnicalInspectionPanel.tsx`).
- Two critical geometry realities inspected directly in `HEAD`:
  1. `geometry/dieCut.ts` (`createDieCutGeometry`) sets `geometry.outerPath` to the closed outer contour (`mm`) and `geometry.path` to `outerPath + Ø4mm hole subpath`, and `geometry/frameSvg.ts` (`dieCutFrameSvg`) maps `cutPath: geometry.path`, `printPath: geometry.outerPath`, `holeAlreadyInPath: true`.
  2. All 18 `public/keychain/frames/frame-*.svg` files use non-zero `viewBox` origins (e.g., `frame-heart.svg` `viewBox="9 0 82 97"`, `frame-flower.svg` `viewBox="5.8558607 0 ..."`) with `M/L/H/V/C/Q/A/Z` commands and a static `<circle id="hole" r="...">` scaled for 30 mm (whereas `loadFrameSvg` normalizes `hole.radiusMm = 2`).
- `package.json` contains zero ZIP dependencies.

## Goals / Non-Goals

**Goals:**
- Deliver a 100% browser-local, lazy-loaded, zero-dependency Internal Workshop Pilot ZIP export behind `?pilot=1` inside `TechnicalInspectionPanel` + a separate `InternalPilotExportDialog`.
- Produce a pixel-registered manufacturing test package (`cut/cutline.svg`, `print/front.png`, conditional `print/back.png`, `print/white-mask.png`, conditional `print/white-mask-back.png`, reused `preview/proof.png`, `manifest.json` v1 with SHA-256 + Phase 4 preflight, and Vietnamese `readme.txt`) explicitly labeled `INTERNAL_DRAFT_ONLY` / `unapproved-draft`.
- Enforce programmatic ZIP round-trip self-verification and frozen-revision cancellation before any browser download or success state.
- Preserve 100% of frozen Phase 1–4 files, customer UX, mobile ergonomics, zero-upload local editing, and zero new analytics events.

**Non-Goals:**
- Changing `earRadiusMm = 5` or `public/keychain/frames/*`, approving any `B01–B13` blocker, or emitting `"Sẵn sàng in"` / `"Đạt chuẩn máy cắt"` claims (deferred to Phase 6).
- Adding PSD (R16), DXF, gloss mask, full-bleed auto-extend (R15), server-side ZIP storage/uploads, duplicate `preflight.json`, `preview/technical-proof.png`, or new npm dependencies.
- Modifying `renderProof.ts`, `proofMetadata.ts`, `CustomerProofDialog.tsx`, `ExportDialog.tsx`, `renderPng.ts`, `preflight.ts`, `workshopProfiles.ts`, `getExportBlocker`, `utils/keychainAnalytics.ts`, or deploying Cloudflare.

## Decisions

### 1. Two-Layer Internal Isolation (`?pilot=1` + `TechnicalInspectionPanel` + Lazy `InternalPilotExportDialog`)
- **Decision:** Detect `?pilot=1` SSR-safely inside `KeychainBuilder.tsx` using `router.isReady` + `router.query.pilot === "1"` (with a `useEffect` fallback checking `new URLSearchParams(window.location.search).get("pilot") === "1"` so initial SSR HTML stays identical to default `/builder/keychain` with zero hydration mismatch, matching the reversible query-flag spirit of `?legacy3d=1` in `hardware3d.ts`).
- When `pilotModeEnabled === false` (all normal customer URLs):
  - `VariantCompareBar` and `TechnicalInspectionPanel` render identically to Phase 4 (`0` pilot controls/wording).
  - `InternalPilotExportDialog` and all `components/keychain-builder/pilot/*` modules are never imported (`0 KB` downloaded on customer page loads).
- When `pilotModeEnabled === true`:
  - `VariantCompareBar` appends a compact `"Pilot"` indicator to `"Kỹ thuật (nháp)"` (`aria-label` remains clear in Vietnamese).
  - `TechnicalInspectionPanel` renders a compact internal-only pilot card at the bottom (inside both desktop collapsible panel and mobile `<= 48vh` Bottom Sheet, preserving Panel `05`, 4-button mobile launcher, `60vh` stage, and zero fixed sticky footer) with an explicit `"Mở xuất gói pilot (ZIP nháp)"` button (`minHeight: { xs: 44, md: 34 }`) that opens a lazily loaded `InternalPilotExportDialog`.
- **Alternatives considered:** Showing pilot export inside `TechnicalInspectionPanel` without `?pilot=1` (rejected — leaks internal workshop ZIP controls to curious customers); placing a button in Panel `05` (rejected — violates strict customer separation and clutters mobile export).

### 2. Separate Pilot Eligibility Engine (`pilot/eligibility.ts`)
- **Decision:** Implement pure `evaluatePilotExportEligibility(input)` consuming the Phase 4 `TechnicalPreflightReport`, `EffectiveSourceDpiReport`, `PhysicalDimensionsReport`, `WhiteMaskAnalysisResult`, and runtime readiness state without mutating `preflight.ts` severities or `getExportBlocker`.
- **Hard-block rules (no bypass checkbox):**
  - `DEMO_SAMPLE_ACTIVE` (`input.isDemoSample === true`)
  - `ART_MISSING` (missing `front` URL or missing `backCustom` URL when `acrylicId === "clear" && backMode === "custom"`)
  - `GEOMETRY_PENDING` (die-cut pending/not ready or `frame === null`)
  - `CONTOUR_DEGENERATE` (die-cut error or invalid/non-finite frame `viewBox` / missing closed cut contour)
  - `SOURCE_DPI_LOW` at `error` severity (`frontDpi?.status === "error"` or `needsCustomBack && backDpi?.status === "error"`, i.e. `< 150 DPI`)
  - `WHITE_MASK_EMPTY` (when front white mask analysis reports `isEmpty === true`; **caveat handled cleanly:** because Phase 4's `useTechnicalInspection` only analyzes `session.view`, if the operator triggers pilot export while `session.view === "back"`, the frozen build pipeline also checks the full-resolution `300 DPI` front white-mask buffer for `coveredPixelCount === 0` and aborts with structured `WHITE_MASK_EMPTY` before packaging — so empty front masks can never slip through regardless of active view!)
  - `SOURCE_DECODE_OR_MEMORY` (source image decode failure, non-finite dimensions, or `300 DPI` canvas exceeding `maxSide = 2048 px` / `maxPixels = 4,194,304`).
- **Warning/info-allowed rules:** `PROFILE_UNAPPROVED`, `UNAPPROVED_CATALOG_VARIANT`, `BACK_ORIENTATION_UNCONFIRMED`, `HOLE_CLEARANCE`, `HOLE_ART_COLLISION`, `ART_OPAQUE_DIECUT`, and `SOURCE_DPI_LOW` at `warning` severity (`150–249 DPI`) remain allowed in Phase 5 internal pilot mode with explicit Vietnamese disclosure in the dialog, `manifest.json`, and `readme.txt`.
- **Alternatives considered:** Reusing `preflight.counts.error > 0` alone (rejected — misses `DEMO_SAMPLE_ACTIVE`, `GEOMETRY_PENDING`, and `WHITE_MASK_EMPTY` which are `warning` in Phase 4); blocking `HOLE_CLEARANCE` / `UNAPPROVED_CATALOG_VARIANT` (rejected — would block 100% of designs before Phase 6 B01/B04 sign-off).

### 3. Flat, Sanitized Millimeter Cutline SVG (`pilot/cutlineSvg.ts`)
- **Decision:** Build a pure-TS SVG path transformer and serializer that converts either `die-cut` or any of the 18 fixed `frame-*.svg` shapes into a flat, origin-aligned millimeter SVG document:
  - Physical dimensions: `finishedWidthMm = sourceWidth * mmPerUnit`, `finishedHeightMm = sourceHeight * mmPerUnit`, formatted to 3 decimals (`toFixed(3)` with trailing-zero trimming only where safe, or fixed 3 decimals for deterministic matching).
  - Document root: `<svg xmlns="http://www.w3.org/2000/svg" width="<W>mm" height="<H>mm" viewBox="0 0 <W> <H>">`.
  - **Outer path (`<g id="cut-outer"><path id="cut-outer-path" ... /></g>`):**
    - For `die-cut` (`frame.holeAlreadyInPath === true`): consume `frame.printPath` (`geometry.outerPath`, outer contour only — **never** `frame.cutPath` so the embedded hole is not cut twice). Normalize coordinates by `(x - minX) * mmPerUnit`, `(y - minY) * mmPerUnit` (identity when `minX = 0, minY = 0, mmPerUnit = 1`).
    - For `frame`: tokenize and transform all SVG path commands (`M/m`, `L/l`, `H/h`, `V/v`, `C/c`, `Q/q`, `A/a`, `Z/z`) in `frame.cutPath` into absolute `mm` coordinates shifted by `(-minX, -minY)` and scaled by `mmPerUnit` (scaling arc `rx, ry` by `mmPerUnit`, preserving `x-axis-rotation`, `large-arc-flag`, `sweep-flag`), asserting the path ends closed (`Z`).
  - **Hole path (`<g id="cut-hole"><circle id="cut-hole-1" cx="<cx>" cy="<cy>" r="2" ... /></g>`):**
    - `cx = (frame.hole.cx - minX) * mmPerUnit`, `cy = (frame.hole.cy - minY) * mmPerUnit`, `r = frame.hole.radiusMm` (`2` mm ⇒ exact `Ø4 mm` regardless of `sizeCm`).
  - **Draft styling & security:** `fill="none" stroke="#000000" stroke-width="0.1"` (neutral draft convention pending B08, zero kerf compensation). Provide a pure `validateCutlineSvg(svgText, expectedBoundsMm)` helper used by both unit tests and the Self-Verification Gate that checks exact `width`/`height`/`viewBox`, presence of `id="cut-outer"` and `id="cut-hole"`, closed outer path (`Z`), finite coordinates, `r="2"`, and absence of forbidden tokens (`<script`, `javascript:`, `http://`, `https://`, `xlink:href`, `<image`, `<foreignObject`, `<style`, `<text`, `<filter`, `on[a-z]+=`, `transform=`).
- **Alternatives considered:** Wrapping raw `frame.cutPath` in `<g transform="scale(...) translate(...)">` (rejected — fragile in RDWorks/LightBurn/CorelDRAW and breaks flat-coordinate contract).

### 4. Origin-Registered 300 DPI Raster Layers, 5-Mode Policy & PNG `pHYs` (`pilot/printLayers.ts`)
- **Decision:** Define a single shared raster coordinate contract anchored to `cut/cutline.svg` `(0, 0)..(finishedWidthMm, finishedHeightMm)`:
  - `outputDpi = profile.printTargetDpi` (`300`).
  - `pixelWidth = Math.round(finishedWidthMm * outputDpi / 25.4)`, `pixelHeight = Math.round(finishedHeightMm * outputDpi / 25.4)`.
  - Enforce hard safety bounds: `pixelWidth > 0`, `pixelHeight > 0`, `Math.max(pixelWidth, pixelHeight) <= 2048`, `pixelWidth * pixelHeight <= 4_194_304` (at max `10 cm`, longest side is `1181 px`, well within mobile/iOS Safari memory budgets).
  - **Edge-to-edge registration transform:** On the offscreen 2D canvas `(pixelWidth, pixelHeight)`, apply `ctx.scale(pixelWidth / sourceWidth, pixelHeight / sourceHeight)` and `ctx.translate(-minX, -minY)` before applying the exact artwork clip (`cutPath` + `printScale`-adjusted `printPath`) and `transform` (`xMm`, `yMm`, `scale`, `rotation`, `flipX`, `mirror`) matching `render2d.ts` and `whiteMask.ts`, then punch the `Ø4 mm` hole (`destination-out` circle at `frame.hole.cx, frame.hole.cy` with radius `frame.hole.radiusMm / mmPerUnit`). Paint **zero** acrylic tint fill, **zero** cut stroke, **zero** hardware, **zero** shadow, **zero** watermark, **zero** UI overlay.
  - **PNG `pHYs` chunk injection & `IHDR`/`pHYs` parser:** Pure-TS PNG chunk utilities insert a standard `pHYs` chunk (`11811 × 11811` pixels per meter, unit `1` = meter, valid IEEE CRC-32) immediately after `IHDR` on every `print/*.png` so RIP/vector software opens the PNG at physical millimeter scale, while `manifest.json` remains authoritative.
  - **5 `backMode` file matrix:**
    | Effective `backMode` | `print/front.png` | `print/back.png` | `print/white-mask.png` | `print/white-mask-back.png` |
    | --- | --- | --- | --- | --- |
    | `material` (`acrylicId !== "clear"`) | Yes (`front-viewed-draft`, `mirrorApplied: false`) | Omitted (`null`) | Yes (front artwork alpha, `#ffffff` opaque on transparent, minus hole; B06 note for opaque acrylic) | Omitted (`null`) |
    | `through-acrylic` | Yes | Omitted (`null`) | Yes (front artwork alpha, minus hole) | Omitted (`null`) |
    | `white` | Yes | Omitted (`null`) | Yes (solid `#ffffff` inside `cutPath`, minus `Ø4 mm` hole, `mode: "solid-fill-backing-draft"`) | Omitted (`null`) |
    | `mirror-front` | Yes | Yes (front mirrored horizontally, `mirrorApplied: true`, pending B07) | Yes (front artwork alpha, minus hole; shared-vs-per-face note pending B06) | Omitted (`null`) |
    | `custom` | Yes | Yes (`backCustom`, `mirrorApplied: false`, pending B07) | Yes (front artwork alpha, minus hole) | Yes (back artwork alpha, minus hole, pending B06) |
  - **White-mask generation:** Read RGBA pixels from the full-res `300 DPI` offscreen canvas (`getImageData`), apply `alpha >= profile.whiteMaskAlphaThreshold` (`16`) ⇒ `RGBA(255, 255, 255, 255)` else `RGBA(0, 0, 0, 0)` (for `white` backing mode: fill `cutPath` in `#ffffff`, punch `Ø4 mm` hole), count `coveredPixelCount`, `opaqueWhitePixelCount`, and `semiTransparentPixelCount` (`1..249`), and release every temporary `<canvas>` (`width = 0; height = 0`) in `finally`.
- **Alternatives considered:** Using `computeKeychain2dLayout` directly for `print/*.png` (rejected — uniform `Math.min` scaling can introduce `0.25 px` letterboxing when `pixelWidth` and `pixelHeight` round independently); always exporting `print/back.png` for 1-sided modes (rejected — risks double-printing 1-sided orders).

### 5. Reused Customer Proof Reference (`preview/proof.png`)
- **Decision:** Call `renderCustomerProofPng` directly from `components/keychain-builder/render/renderProof.ts` using the frozen snapshot `{ frame, config, frontImage, backImage, activeVariantLabel, createdAt }`, convert its `Blob` to `Uint8Array`, and place it at `preview/proof.png` (`role: "reference-proof"`). Zero edits to `renderProof.ts` or `proofMetadata.ts`.
- **Alternatives considered:** Building a second `preview/technical-proof.png` renderer (rejected — duplicates Phase 4 interactive inspection and increases mobile canvas memory).

### 6. Zero-Dependency Lazy ZIP Codec (`pilot/zipCodec.ts`) & SHA-256 (`pilot/sha256.ts`)
- **Decision:**
  - Implement a minimal PKWARE ZIP writer + round-trip reader in pure TypeScript using `STORE` (compression method `0`), standard IEEE 802.3 CRC-32, UTF-8 general-purpose flag bit 11 (`0x0800`), deterministic DOS date/time (`2026-01-01 00:00:00`), and lexicographically sorted entry paths.
  - Because `print/*.png` and `preview/proof.png` are already zlib-compressed PNGs (~95% of archive bytes) and `cut/cutline.svg`, `manifest.json`, and `readme.txt` total ~15–25 KB, `STORE` delivers nearly identical size to DEFLATE with `0` new dependencies, `0` WASM/CSP risk, and full control over deterministic byte output + round-trip verification across Chromium, Safari/iOS, Node 22, and Cloudflare/Vinext.
  - Implement `computeSha256Hex(bytes)` using `globalThis.crypto?.subtle?.digest("SHA-256", ...)` when available, with a pure-TS FIPS 180-4 SHA-256 fallback verified against official NIST test vectors in unit tests (guarantees hashing works even over non-HTTPS LAN testing).
  - Dynamically `import("./pilot/buildPilotPackage")` and `import("./pilot/InternalPilotExportDialog")` strictly when `?pilot=1` is active so initial customer page loads fetch `0 KB` of pilot code.
- **Alternatives considered:** Adding `fflate` or `jszip` (rejected — unnecessary dependency/license overhead for ~10–15 KB text savings).

### 7. Manifest v1, Vietnamese `readme.txt`, Self-Verification Gate & Frozen Cancellation
- **Decision:**
  - **Safe ASCII filename:** `INUT-keychain-pilot-<safe-ref>-r<designRevision>-INTERNAL-DRAFT.zip`, where `<safe-ref>` is derived strictly from `buildLocalProofReference(config, activeVariantLabel)` normalized to lowercase ASCII `[a-z0-9-]` (never original uploaded filename, never PII).
  - **`manifest.json` (`schemaVersion: 1`):** Records `format: "inut-keychain-workshop-pilot"`, `releaseStatus: "INTERNAL_DRAFT_ONLY"`, `approval: "unapproved-draft"`, `operatorReviewRequired: true`, `unresolvedBlockers: ["B01".."B13"]`, `generatedAtIso`, `designRef`, `revisions` (`designRevision`, `geometryRevision`, `activeVariantId`, `geometryAlgorithmRevision`), `profile`, `units: "mm"`, `sizeSemantic`, `geometry` (explicitly separating `finishedBoundsMm`, `printableBoundsMm`, and `placedFaceBoundsMm` per Phase 4 Retro Obs #3, plus `canvasBoundsMm`, `hole`, `border`, `vectorFile`, `cutStrokeConvention`), `material`, `raster` (`outputDpi`, `pixelWidth`, `pixelHeight`, `originMm`, `rounding`, `physChunkWritten`, `sourceDpi`), `faces`, `ink`, `preflight` (Phase 4 report + `pilotEligibility`), and sorted `files[]` (`{ role, path, mimeType, bytes, sha256 }`) for all non-manifest entries (no circular self-hash).
  - **Self-Verification Gate (`verifyPilotZipArchive`):** Re-parses the finalized `Uint8Array` ZIP before returning success or enabling download:
    1. EOCD, Central Directory, and Local File Header structural match; exact sorted entry set; zero duplicates; zero empty files (`bytes > 0`); zero traversal/unsafe paths (`..`, leading `/`, `\`, control chars); recomputed CRC-32 matches header.
    2. Every `.png` passes 8-byte PNG signature + `IHDR` parse; every `print/*.png` matches `manifest.raster.pixelWidth × pixelHeight` and valid `pHYs` (`300 DPI`); `preview/proof.png` matches `1600 × 1080`.
    3. `cut/cutline.svg` passes `validateCutlineSvg` (exact `mm` width/height/viewBox, `cut-outer` closed path, `cut-hole` `r="2"`, zero forbidden tags/URLs/transforms).
    4. `manifest.json` parses cleanly, matches `INTERNAL_DRAFT_ONLY` / `unapproved-draft` / `operatorReviewRequired: true` / `B01–B13`, contains zero forbidden claims (`"Sẵn sàng in"`, `"Đạt chuẩn máy cắt"`, `cdn.sanity.io`, `?design=`), and recomputed SHA-256 + byte length of every extracted non-manifest entry matches `manifest.files[]` byte-for-byte.
    5. `readme.txt` is non-empty UTF-8 containing `INTERNAL_DRAFT_ONLY` and zero forbidden claims.
  - **Frozen-revision snapshot & cancellation:** Capture immutable inputs at trigger time (`config`, `frame`, decoded `frontImage`/`backImage`, `dimensions`, `frontDpi`/`backDpi`, `preflight`, `designRevision`, `geometryRevision`, `activeVariantId`, `activeVariantLabel`). Guard every async stage and final `<a download>` with `AbortController` + `(requestId, designRevision, geometryRevision, activeVariantId)`. Clicking `"Hủy"`, closing the dialog, editing config, or switching/deleting A/B variants aborts immediately, clears any prior success state, and cleans up canvases/object URLs in `finally`.

## Risks / Trade-offs

- **[Risk] Active view is `"back"` when operator opens Pilot Export (so Phase 4 `useTechnicalInspection` analyzed back white mask instead of front)** → **Mitigation:** `evaluatePilotExportEligibility` checks `whiteMask` when `whiteMask.side === "front"`, and `buildPilotPackage` always computes the full-resolution `300 DPI` front white-mask buffer and enforces a hard `WHITE_MASK_EMPTY` abort if `coveredPixelCount === 0` before archive creation.
- **[Risk] `whiteMask.ts` `drawArtworkForMask` is currently module-private** → **Mitigation:** Export a clean, read-only pure helper (or place shared clean-artwork projection logic in `pilot/printLayers.ts` verified by pixel-parity unit tests against `render2d.ts` and `whiteMask.ts`) without altering `render2d.ts` or any frozen Phase 1–3 file.
- **[Risk] Legacy `?design=<id>&pilot=1` snapshots loaded from `cdn.sanity.io` may fail CORS or canvas taint on misconfigured assets** → **Mitigation:** Reuse `loadSanityImage` (which already enforces `crossOrigin = "anonymous"` and canvas-read verification); surface a clear local error without mutating the loaded snapshot or uploading anything.
- **[Risk] Mobile RAM spikes when holding `1600×1080` proof + `300 DPI` print canvases simultaneously** → **Mitigation:** Generate proof and print canvases sequentially, extract `Uint8Array` bytes immediately, and zero each canvas (`width = 0; height = 0`) in its own `finally` block before allocating the next canvas; cap raster sides at `<= 2048 px`.
- **[Risk] SSR hydration mismatch if `?pilot=1` is read synchronously from `window.location` during initial render** → **Mitigation:** Default `pilotModeEnabled` to `false` during SSR/initial render and enable it via `useEffect` once `router.isReady` (or client `window.location.search`) confirms `pilot=1`.
- **[Risk] Unintended side effects on `public/search-index.json` or `tsconfig.tsbuildinfo` during build/typecheck** → **Mitigation:** Restore both files via `git checkout -- public/search-index.json tsconfig.tsbuildinfo` and keep `import "vinext/types/augmentations";` intact in `next-env.d.ts` before committing.

## Migration Plan

- **Rollout:** Ships strictly behind explicit `?pilot=1` URL opt-in (`INTERNAL_DRAFT_ONLY` / `unapproved-draft`), invisible to regular customers on `/builder/keychain` and `/builder/keychain?design=<id>`. Zero schema migrations, zero CMS changes, zero Cloudflare deployment in Phase 5.
- **Rollback:** Removing the `?pilot=1` gate wiring in `KeychainBuilder.tsx` (or reverting the Phase 5 commit) instantly disables all pilot export code with zero impact on saved `?design=<id>` snapshots, 6 showcase PNG exports, dual-face customer proof, Phase 4 technical inspection, or `inut-lighters-cart`.
