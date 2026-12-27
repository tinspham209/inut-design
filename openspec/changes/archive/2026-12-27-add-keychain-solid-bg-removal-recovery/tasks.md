# Tasks — Solid-color removal

## 1. Analyzer and encoding

- [x] 1.1 Extend `image/removeSolidBackground.ts` with perimeter sampling, manual color override and configurable edge-only fill. Test yellow, white, black, pastel, transparent, edge contact, gradient and enclosed same-color details in `scripts/tests/keychain-solid-bg.test.mjs`.
- [x] 1.2 Measure final alpha and validate PNG output. Test feathered remnants, one-pixel strokes, empty and unchanged output, <2% and >96% coverage, unchanged alignment and a valid shirt contour. Assert actual MIME and alpha after encoding.

## 2. Integrate after crop

- [x] 2.1 Replace automatic opaque commit with review in `KeychainBuilder.tsx` and update `image/inputSelection.ts`. Prove no silent mutation, no removal for fixed frames, samples or explicit source choices and no AI requests.
- [x] 2.2 Add `SolidBgRemovalEditor` with swatch, keyboard/tap sampling, sensitivity, contrast and zoom, reset, cancel, confirm and frame fallback. Check mobile targets, focus, rapid slider changes and invalidation when final pixels disagree with the draft.
- [x] 2.3 Commit the processed source and support original/re-edit. Verify cutout → crop → Undo → original, delayed replies across A/B, same-original URL changes, mock upload selection and saved-link reload with no stale refs or duplicate processing.

## 3. Integration

- [x] 3.1 Run both WebP and JPEG controls at 5 cm / 2 mm on 1366×768, 390×844 and 360×800. Inspect collar, sleeves, black stroke, enclosed yellow halo and flowers at 2× on dark and light backgrounds. Check no outer rectangle, no holes, one valid contour and zero editing uploads. Record private originals separately from synthetic fixtures and mark missing evidence pending.
- [x] 3.2 Run `node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/keychain-*.test.mjs`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit` and `pnpm build:vinext`. Record results separately from pending device checks.
