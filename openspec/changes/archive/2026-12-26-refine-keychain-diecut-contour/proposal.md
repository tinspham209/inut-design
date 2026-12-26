# Proposal — Smooth, evenly spaced keychain die-cut edges

## Why

The cut on `/builder/keychain` can drift from the visible edge of the uploaded artwork, and zooming the front image or viewing an asymmetric design from behind can clip it. A guest choosing 2 mm of acrylic should see that gap around the entire exposed body and get the same outline in the draft cutline.

## What Changes

- Build one smooth closed outer contour around the oriented front artwork, including opaque white. Keep the ordinary body within **±0.10 mm** of the chosen clearance, with no artwork lost. Widen only locally at the lug, narrow gaps and necessary bridges. Preserve broad concavities and reject disconnected results with guidance.
- Use a rounded **Ø8 mm draft lug** with an upper attachment, a single Ø4 mm hole and a smooth neck. Keep workshop approval pending. Preserve the selected longest dimension including the lug within ±0.10 mm.
- Show die-cut clearance in millimeters, default 2.0 mm, minimum 0.5 mm, step 0.5 mm, up to 6.0 mm subject to size. Disclose adjustments to older designs, keep saved records intact and report the same effective value in the controls, proof and inspection.
- **BREAKING** for die-cut front editing only. Lock independent front pan and zoom in 2D and 3D. Keep view zoom available. Rebuild the outline on rotation or flip with the lug above the artwork. Preserve independent custom-back editing and fixed-frame controls.
- Retain original transparent PNGs, including transparent padding. Correct rear-view registration for asymmetric die-cuts across 2D preview, overlays, showcase and proof. Preserve 3D orientation and physical pilot registration.
- Verify the final curve against the artwork before accepting it. Exercise the same outline in 3D and internal pilot SVG. Update the draft geometry revision and related checks.

Defer smoothing presets, crystal rims, stage shadows, new 3D tessellation or loader choices, and horizontal hole controls. These can be evaluated independently once the measured contour is correct.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keychain-preview-experience` — Specify the clearance and connectivity guarantees, front editing constraints, rear registration, draft dimensions and consistency of preview and output.

## Impact

- Affects the browser geometry worker, image preparation, state and A/B caching, 2D and 3D controls, rendering, technical inspection, customer proof and internal pilot package. See [design](design.md) for the observed baseline and [tasks](tasks.md) for implementation checks.
- Keep `KeychainConfig` v1, stored media, share links, upload timing, analytics, cart and fixed-frame geometry intact. No new runtime dependencies planned. The pilot stays `unapproved-draft` with B01–B13 fail-closed. The tolerances describe digital geometry only.
