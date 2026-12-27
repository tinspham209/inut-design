# Proposal — Canvas-first keychain editing

## Why

The handoff reports crowded controls, hidden recovery actions and clipped exports. Guests need to see their artwork and the next useful action on small screens.

## What Changes

- **P0 usability** — keep artwork, hanging lug, recovery and download actions reachable. Provide a single prominent action when useful, 44 × 44 CSS px mobile targets, keyboard access and automatic 2D fallback on WebGL failure.
- **P0 layout** — use a compact header, one view row, a collapsible five-tab mobile sheet, a contextual desktop panel, “Thêm” and a download chooser.
- **P1 polish** — refine spacing, grid and visual treatment after interaction checks. Keep INUT colors and the existing default dark backdrop.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keychain-preview-experience` updates entry, editing controls, blockers, comparison, proof and technical inspection placement.

## Impact

Prepare layout against the agreed states early. Integrate after intake, crop and solid-color recovery. Scope chrome to `pages/builder/keychain/index.tsx` and `components/layout/builder.tsx`. Reuse builder controls, the two previews, dialogs, A/B and gated inspection. Preserve cart, tracking, snapshot and manufacturing safeguards. Exclude a theme system, a new state library and changes to rendering math.
