# Tasks — refine-keychain-diecut-contour

## 1. Reproduce and measure before changing the algorithm

- [x] 1.1 Add a geometry test helper alongside `scripts/tests/keychain-geometry.test.mjs` that independently measures final SVG curves against placed source alpha. Verify it detects a local inward dent, outward bulge, missing accent, open seam, self-intersection and hole collision even when bounds and segment counts look correct. Check against known circle and rounded-rectangle distances.
- [x] 1.2 Record the existing 5 cm, 2 mm baseline, one front zoom, zero border and through-acrylic rear using the supplied noodle PNG when available locally. Include original versus processed source and normal versus enlarged views. Reproduce the failure in a synthetic asymmetric white-edged fixture with transparent padding for repeatable tests. Keep guest pixels out of public fixtures and version control.

## 2. Protect the source, units and editing state

- [x] 2.1 Preserve transparent originals in `image/removeSolidBackground.ts` and the source flow in `KeychainBuilder.tsx`. Test padded PNG, opaque white edging, explicitly processed snapshots and opaque black/white backgrounds in the image and render suites. Assert correct toggle state and zero uploads while editing.
- [x] 2.2 Share the die-cut conversion and range between `controls/ShapeControls.tsx`, `hooks/useKeychainState.ts`, worker inputs, inspection and proof. Test default 2 mm, 0.5 mm steps, 4.5 mm maximum at 3 cm and 6 mm maximum otherwise. Cover v1 values 0, 3, 5, 17, 20, 48, 60 and 80, size changes, adjustment notices, fingerprint reuse and unchanged frame controls.
- [x] 2.3 Protect the die-cut front against independent pan or zoom in the reducer, `PreviewToolbar.tsx`, `Preview2D.tsx` and `Preview3D.tsx`. Test entry with existing transforms, reset, pointer, keyboard and touch. Check view zoom still works, the limitation is explained and custom back and fixed frames remain editable.
- [x] 2.4 Connect orientation to `geometry/imageAlpha.ts`, `hooks/useDieCutGeometry.ts`, state revisions, worker requests and the comparison cache in `KeychainBuilder.tsx`. Test 90° turns, flip, combined transforms, a legacy non-right angle and reset on padded non-square art. In `keychain-variant-comparison.test.mjs` prove stale replies are discarded and same-source A/B orientations remain isolated without retracing on camera changes.

## 3. Build and validate a single physical cut

- [x] 3.1 In `geometry/dieCut.ts` and `dieCut.worker.ts` establish one uniform pixel-edge-to-mm placement and distance offset. Compare with the independent reference at sizes 3–10 cm, minimum, default and maximum borders. Check diagonal edges, tiny strokes, alpha threshold, padding and aspect ratio. Preserve worker cancellation and bounded resources.
- [x] 3.2 Join nearby offset pieces locally, mark permissible widening spans and keep broad notches. Test residual gaps on both sides of the initial 1 mm limit, detached accents, enclosed voids, a U-notch, point contacts, empty masks and remote islands. Require one complete outer loop after joining and Vietnamese recovery on failure.
- [x] 3.3 Integrate the Ø8 mm draft lug, tangent neck and Ø4 mm hole. Solve artwork scale against final curve extrema including the lug. Check ≥0.50 mm hole-edge clearance, nominal 2 mm wall, positive attachment and longest dimension ±0.10 mm on wide, tall, rotated and top-heavy designs including 3 cm with minimum border.
- [x] 3.4 Fit one periodic smooth curve with local refinement. Before marking geometry ready, check containment, topology, continuity and the full distance band after serialization. In `keychain-geometry.test.mjs` replace command-letter-only quality checks with physical measurements, seam and curvature checks, deterministic output and forced rejection of an unsafe fit. Report the worst local error and exception spans. Confirm the 2 mm ordinary body stays within 1.90–2.10 mm in both directions.
- [x] 3.5 Verify pending, invalid and superseded geometry never renders or exports as current. Exercise retry and fallback to a fixed frame without losing artwork. Confirm unrelated draft preflight warnings stay advisory.

## 4. Align previews and exported geometry

- [x] 4.1 Propagate the same placement through `geometry/frameSvg.ts`, `render/render2d.ts`, `inspection/whiteMask.ts`, `inspection/dimensions.ts` and `pilot/printLayers.ts`. Compare pre-clip front alpha, draft mask, DPI and registered pilot raster for original, rotated and flipped art. Check no double transform or pixel-axis stretch.
- [x] 4.2 Reflect the complete rear die-cut presentation, including `inspection/overlay2d.ts`, hole and hardware attachment. Test all five back modes in render, inspection and customer-proof suites. Check asymmetric edge registration, custom text and drag direction, solid fills and no view reflection in pilot coordinates or 3D textures. Confirm all six showcase variants remain backdrop-independent.
- [x] 4.3 Use the existing `preview/KeychainMesh.tsx` path consumer first. Verify geometry winding, open hole, UV alignment, ring clearance and front/oblique/rear views in enhanced and legacy 3D. Run `keychain-3d-view.test.mjs` and `keychain-3d-hardware.test.mjs` for mapped rings 01/03/04/06/07 at 3, 5 and 10 cm and catalog thicknesses 2, 3 and 5 mm. Record any remaining tessellation issue separately.
- [x] 4.4 Update `render/proofMetadata.ts`, inspection, both pilot revision producers (`manifest.ts`, `buildPilotPackage.ts`), readme wording and `docs/keychain-workshop-signoff-checklist.md`. Verify effective mm, draft Ø8 status and matching revision in the package. Distinguish the synthetic workshop pack from real worker output. Run inspection, proof, pilot-export and rollout-gate tests with B01–B13 still locked.
- [x] 4.5 Round-trip an actual worker contour through `pilot/cutlineSvg.ts` and ZIP verification. Parse the final millimeter SVG, check one closed outer contour and one separate Ø4 mm hole, and repeat the clearance and bounds checks after normalization and rounding. Include an unchanged fixed-frame control.

## 5. Verify the integrated result

- [x] 5.1 Run `pnpm lint`, `pnpm exec tsc --noEmit`, `node --test scripts/tests/keychain-*.test.mjs` and `pnpm build:vinext`. Report failures and inspect the diff for unintended changes to v1, CMS, uploads, analytics, cart, idea files or generated evidence.
- [x] 5.2 Use `agent-browser` at 1440×900, 390×844 and 360×800. Capture matched before/after front, rear, neck and broad-curve details with the same art, scale and backdrop. Compare stage zoom with a fresh high-resolution render. Check rotation, flip, A/B, share hydration, proof, 3D, disabled WebGL, mobile overflow, accessible targets, no premature uploads and no page errors. Use local or mocked persistence for export checks.
- [x] 5.3 Profile repeated 5 and 10 cm runs with 2000 px artwork. Record device, cold and warm worker timings, p50/p95, end-to-end latency and peak working buffers against the design targets. Report missed budgets and any unverified physical or visual checks alongside the distance results.

## Workflow follow-up

- Present measured results and paired screenshots for owner review before archive. Digital acceptance does not authorize production cutting.
