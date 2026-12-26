# Design — Die-cut registration and clearance

## Context

See [proposal](proposal.md) and the [behavior contract](specs/keychain-preview-experience/spec.md). The baseline below is an observation of the existing application, before implementation.

On 2026-12-24, the 2000 × 1336 transparent noodle illustration supplied for review was imported at `/builder/keychain` in a desktop browser. The reference is the **outer white edge**. The orange stroke is printed content. The screenshot alone does not establish the original slider or transform settings.

| 5 cm, 2D | Measured on the existing path |
| --- | --- |
| Front, 2 mm, identity | Approx. 1.83–2.11 mm on the body, 0 of 4,778 boundary centers outside |
| Front, same border, one artwork zoom (+10%) | 1,679 boundary centers outside, unchanged worker result |
| Rear, through acrylic, same border, reset artwork | 995 boundary centers outside the unreflected outline |
| Front, zero border, identity | 2,409 boundary centers outside |

For diagnosis, sample 30 points per quadratic, excluding the box within 7 mm horizontally of the hole center and above its center + 6 mm for the body range. Compare to nearest occupied boundary pixel centers in placed mask coordinates. Count outside centers over the whole mask using the actual outer path and observed draw transform. These are sampled estimates, neither lost-area percentages nor production tolerances. Original PNG and auto-cropped 1940 × 1313 WebP returned the same 5 cm ranges and counts at 0 and 2 mm. At 2 mm the original also measured about 1.84–2.11 mm at both 3 and 10 cm. The acceptance checks below replace this coarse diagnostic exclusion box.

- `geometry/dieCut.ts` already has a Euclidean distance transform, coverage threshold, expansion and marching squares. Its 7 samples/mm, pixel-center versus image-edge coordinates, binary downsampling, smoothing, uneven simplification and final global rescale can accumulate error. The last scaling also affects the lug and border. The measurements do not isolate each term.
- `hooks/useDieCutGeometry.ts` traces an untransformed image while `render/render2d.ts` applies front transforms inside a fixed clip. Neither the geometry revision nor the A/B frame key tracks orientation. Rear rendering can flip just the image. These registration errors persist with any curve fitter.
- The UI, reducer, worker and inspection have different border limits. Proof currently reports pixels. The proposed global closing, Gaussian smoothing, Taubin passes and two fitters would add independent sources of displacement. Equal segment lengths, a particular SVG command or a bounding-box check cannot certify clearance.

## Goals / Non-Goals

**Goals**

- Protect every front component and produce a visually fair, measurable, single-piece contour. Make the serialized result the acceptance boundary.
- Keep the current worker, v1 storage, one shared outline and distinct display and pilot coordinate systems.

**Non-Goals**

- No redesign of fixed frames, custom-back fitting, acrylic styling, 3D loader or hardware. No new presets, machine kerf, workshop approval, backend or schema migration.

## Decisions

### 1. Define one source and physical placement

Keep the existing tracing threshold of alpha ≥16/255 on the selected source, including white and semi-transparent strokes. Preserve original color and alpha for rendering. Treat lower alpha as fringe for contour measurement and test that visible fringes are not clipped. Keep interior transparency in the print. Use only the exterior for cutting. Skip automatic crop/re-encode of transparent originals in `image/removeSolidBackground.ts`. Keep explicit processed selections, demo handling and local removal for solid opaque backgrounds.

Use one uniform source-to-mm mapping with pixel edges at integers and centers at half-integers. Track original canvas dimensions, transparent offsets and the tight alpha bounds separately. Apply flip and rotation about the same pivot in tracing and rendering, including padded and non-square inputs. Use the existing orientation support in `geometry/imageAlpha.ts` and retain the placement of the **original** image relative to the oriented mask. For arbitrary legacy angles use transformed corners and the inverse mapping to recover placement. Never stretch the original into the rotated bounding rectangle. Keep 2048 as a working raster bound, checking thin features against the source before reducing it. Preserve small components conservatively or report failure if they cannot be represented.

Derive front drawing, draft mask, DPI and pilot placement from this mapping. Apply orientation once to each output, with no second transform of an already oriented image. Custom back keeps its own fit and edit transform. Its shape cannot modify the front cut.

### 2. Use one border policy and one geometry identity

- Convert the existing v1 `cutBorderPx` by 10 units/mm, default 20. Keep `shape.paddingMm` separate and preserve legacy `smoothness` values without exposing presets or letting them change the physical tolerance.
- Start from the existing size cap in the controls, clamp to 6 mm and round the cap down to a half step. This gives **4.5 mm at 3 cm and 6 mm at 4–10 cm**. Enforce a 0.5 mm minimum. Snap other legacy values to the nearest half step (ties up) then clamp. Fixed frames keep their own pixel rules.
- At die-cut entry, hydration and size changes, normalize only the active draft. Show old and new values when adjusted. Recenter the front and restore scale 1 with an explanation if needed. Keep rotation, flip and the original saved record. Bind the saved fingerprint to its original values before adjustment. Never attach a stale share link to adjusted content.
- Guard front edits at the state boundary and in both preview toolbars and pointer handlers. Leave camera, keyboard view controls, fixed frames and custom back intact. Reset front orientation through the same change path.
- Include effective source, size, border and oriented front rotation/flip in the geometry revision inputs, worker request identity and `KeychainBuilder.tsx` comparison cache key. Retain existing relevant shape fields and stale-response guards. Do not retrace on camera or custom-back events. Clear mismatched frames immediately and keep proof, export and inspection tied to the current variant and revision.

### 3. Offset first and smooth only within a measured allowance

1. Solve for the **artwork scale** inside the finished envelope. Use a padded physical grid and the existing Euclidean distance transform to extract the level at border distance b from the oriented foreground. Correct the center-to-edge convention. Compare against an independent source boundary, especially on diagonals. Start with the existing primitives and refine only where needed. Include padding and lug in memory accounting.
2. Offset all components together. Allow overlap to join them naturally. For nearby residual gaps, try a localized rounded join only between facing edges. Start with a maximum **1 mm residual gap after offset**, using the same limit for narrow channels. Determine those spans on the unsmoothed offset before fitting. Keep broader valleys open. Do not fill the entire silhouette with a convex hull or apply global closing. Keep the bridge only if it forms a positive-width connection with no pinch or new island. A missing accent is a failure.
3. Place a 4 mm radius lug over the oriented top center, centered on a 2 mm radius hole. Keep the hole center at least 2.50 mm from the closest protected artwork. Blend outward only near the two neck contacts with tangent joins. Preserve the exposed round crown and nominal 2 mm wall. Verify the entire hole, wall and joined body after fitting. Reject a floating ear or unavailable clearance.
4. Stitch complete loops, resolving ambiguous cells consistently. Require return to the starting edge. Reject open chains, self-crossings, point contacts and multiple external components after joins. Ignore enclosed transparency only for the outer cut. Selecting the largest loop can silently discard art.
5. Start with a single periodic cubic representation using arc-length samples and shared tangent directions, including the seam. Adapt spacing and shorten handles locally where the curve leaves the allowed band. Preserve true straight runs. Avoid an unconditional chain of blur, relaxation and simplification. Keep a failing fixture and measurements before replacing the fitter. Do not ship a second unchecked fallback.
6. Measure actual curve extrema, including the lug, after fitting. Correct artwork scale with bounded iteration and rebuild physical offsets if necessary. Use the same units in `frameSvg.ts`, 2D, 3D and pilot. Account for the existing `sizeCm × 10 / max(viewBox)` conversion in each consumer. Do not fix size by silently shrinking clearance. Validate again after normalization and SVG rounding. Bound retries and fail with a Vietnamese remedy if the final shape cannot pass.

### 4. Check the final curve independently

Use the final millimeter path and pre-clip placed alpha boundary. Include all edge spans, transitions, extrema and the closing join. Test against the original protected pixel footprints or an independently traced subpixel reference with bounded error. A blurred working grid cannot serve as its own reference.

- Verify containment of every protected component, a simple closed outer loop, a single internal hole and no intersection with artwork. Check the minimum distance from hole edge separately.
- Measure nearest Euclidean distance from cut to art and from exposed art to cut. Require `b − 0.10 ≤ distance ≤ b + 0.10 mm` on ordinary spans. For the reverse check use exposed source edges with a reachable outward offset, excluding enclosed voids and occluded sides of joined fragments. Pre-mark the actual lug, neck, bridge and narrow-channel spans by construction. Only the upper bound is waived there. Never label errors as exceptions after measurement.
- Use adaptive subdivision with curve-to-chord and distance uncertainty included in the budget. For example, a 0.02 mm arc interval permits up to 0.01 mm variation from its nearest endpoint. Refine ambiguous intervals or reject them. Report min, max, worst location, exception extents and any clipped area. Never pass on a mean or percentile alone.
- Test tangent continuity at joins and seam after serialization, absence of reversals on convex arcs, and preservation of a straight segment and a broad U-notch. Compare outlines at equal scale, normal view and enlarged view. Separate stage raster zoom artifacts from vector errors by checking a fresh high-resolution render of the same path.
- Enforce validity in the worker with bounded spatial queries. Use a separate dense test oracle for fixtures and parsed pilot SVG. Keep invalid geometry on the existing pending/error path. Draft technical preflight remains advisory.

### 5. Register consumers without a second solver

Use the same outer path for the print clip and pilot outer contour. Embed the hole once for the 2D/3D cut shape. Pilot SVG uses the outer path plus a separate circle. Verify winding, mesh opening, UV placement and hardware clearance with the existing loader and tessellation before considering any 3D change.

For rear 2D die-cut presentation reflect the frame around its actual midline including origin, clip, rim, hole and hardware anchor. Reflect through-acrylic and mirrored-front artwork once with that frame. Compensate the reflection for custom art before screen-space edits. Fill white and material against the reflected cut. Reuse the projection for overlay strokes and draft white-mask collision checks. Keep presentation reflection out of texture generation and physical pilot layers. Preserve the pilot orientation convention pending B07, checking raster-to-cut registration separately.

Share the effective border with `inspection/dimensions.ts` and `render/proofMetadata.ts`. Coordinate the new draft geometry revision in both `pilot/manifest.ts` and `pilot/buildPilotPackage.ts`. The workshop test-pack uses hand-authored paths and cannot substantiate the new algorithm. Keep synthetic provenance explicit.

## Risks / Trade-offs

- **Raster resolution and narrow features** → Bound grid and retry cost, test at 3, 5 and 10 cm with padded, diagonal, thin and large inputs. Preserve the active draft on failure.
- **Latency and memory** → Record worker time separately from decode and UI latency. Compare repeated runs on the same device for 2000 px fixtures. Retain <200 ms worker time and <25 MB working memory as profiling targets. Report p50, p95, peak buffers and device, including any missed target. Avoid brittle single-run test timeouts.
- **Digital versus workshop dimensions** → Ø8 remains a candidate. B02, B04, B07 and B12 remain unresolved. Preserve all B01–B13 locks.

## Migration Plan

No stored record rewrite. Recompute on load and disclose adjusted drafts. Test an unchanged v1 link and a normalized legacy link separately. Roll back the geometry, editing, projection and draft revision together if acceptance fails. Recheck older links without deleting or modifying saved assets.
