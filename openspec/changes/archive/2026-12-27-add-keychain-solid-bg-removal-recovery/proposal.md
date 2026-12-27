# Proposal — Recover artwork on a uniform colored background

## Why

The current detector rejects the yellow background in the handoff. Removing every matching pixel would erase the enclosed yellow outline and flowers.

## What Changes

- Estimate a background color from the perimeter. Offer a preview, color sampling, sensitivity adjustment, Undo and “Giữ nền trong khung”.
- Preserve transparent originals and isolate only edge-connected background. Apply an opaque cutout after confirmation and keep its source.
- Verify both the handoff WebP and a JPEG control, including the resulting contour and interior details.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keychain-preview-experience` adds confirmed local solid-color removal for front die-cut designs.

## Impact

P0, third integration. Develop the pure analyzer alongside crop. Integrate after `fix-keychain-image-intake-and-paste` and `add-keychain-smart-crop-recovery` so a cutout with stray fragments can continue into crop. Extend `image/removeSolidBackground.ts` and the builder's source selection, guidance and recovery controls. Keep the original/processed v1 export contract. Exclude AI, arbitrary photo segmentation, brushes and custom-back processing changes.
