# Proposal — Recover disconnected artwork with a reversible crop

## Why

The [27 December handoff](../../idea/builder-keychain/INUT-Keychain-Builder-27-12-2026.handoff.md) reports distant notes and page numbers on 15460.png and 15461.png. Automatically dropping small regions would also remove intentional lettering or accents.

## What Changes

- Offer “Chọn vùng cắt” for a disconnected front. Show original context, a conservative suggestion, live contour, manual adjustment and a fixed-frame alternative.
- Apply only a confirmed, valid crop. Preserve the uncropped source for Undo and re-crop in that variant during the session.
- Feed one approved image to preview, print, proof and eligible pilot outputs. Save only approved crop pixels for that front.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keychain-preview-experience` adds user-confirmed rectangular crop recovery.

## Impact

P0, second integration after `fix-keychain-image-intake-and-paste`. The pure suggestion helper can progress alongside the solid-color analyzer. Own `image/smartCrop.ts`, `controls/SmartCropEditor.tsx`, session references in `image/variantComparison.ts` and crop wiring in `KeychainBuilder.tsx`. Reuse the existing geometry worker, placement and media store. Exclude automatic deletion, lasso tools, larger bridges and saved edit history.
