# Tasks — Smart crop

## 1. Suggestion and coordinates

- [x] 1.1 Add the pure suggestion helper and `scripts/tests/keychain-smart-crop.test.mjs`. Test synthetic surfboard and mascot sheets, nearby accents, a 66 px caption gap, equal subjects, blank input and faint lettering. Assert no silent exclusion.
- [x] 1.2 Map zoomed crop bounds to oriented source pixels and encode the approved slice to PNG. Check edge clamping, EXIF, flip, 90° and legacy rotation, repeated re-crop and allocation failure against asymmetric fixtures.

## 2. Editor after intake integration

- [x] 2.1 Connect `SmartCropEditor` to the shared disconnected error. Test full-canvas context, dimming, drag, reset, keyboard, focus restoration, 44 px handles and unobstructed actions at 360×800 and 390×844.
- [x] 2.2 Reuse the geometry request path for live previews. Exercise rapid drag, timeout, cancel and stale worker completion. Verify confirmation waits for the current final mask, including 1024/2048 disagreement, blank selections and invalid cuts.
- [x] 2.3 Implement variant-local Undo and re-crop in the builder and `image/variantComparison.ts`. Test A/B clone, switch, delete A, replace, reset, load and unmount in `keychain-variant-comparison.test.mjs`. Verify retained blobs survive and abandoned ones are released.

## 3. Integration

- [x] 3.1 Compare 2D, 3D, rear mirror/custom, showcase PNG, proof and eligible pilot geometry at 3/5/10 cm with min/default/max borders. Use the existing geometry oracle for registration and hole checks. Verify mock upload excludes the sheet, Undo works after export and reload uses only the crop.
- [ ] 3.2 Check the two private PNGs when available at 5 cm / 2 mm on 1366×768, 390×844 and 360×800. Inspect board, tray, ears and hat, excluded captions and page numbers, frame fallback, Undo and zero editing uploads. Keep private files out of logs and git. Mark unavailable checks pending.
- [x] 3.3 Run `node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/keychain-*.test.mjs`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit` and `pnpm build:vinext`. Record results separately from pending device checks.
