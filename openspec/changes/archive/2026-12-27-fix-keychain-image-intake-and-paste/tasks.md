# Tasks — Image intake

## 1. Entry and selection

- [x] 1.1 Restore `initialKeychainSession.preview` to 2D and update `keychain-render.test.mjs`. Check fresh and saved-link entry without eager WebGL, 3D assets or AI requests and verify explicit 3D still opens.
- [x] 1.2 Harden `image/deferredUpload.ts`. Exercise PNG, JPEG and WebP across empty, alias, uppercase, conflicting and spoofed inputs, corrupt/empty bytes, 10 MiB and 40 MP boundaries, EXIF 6 and mirrored images. Assert the prior face stays intact on failure.
- [x] 1.3 Unify picker, stage and face drops, shortcut and gesture reads in `KeychainBuilder.tsx` and controls. Test one image with multiple representations, multiple images, HTML/text, editable/modal targets and denied permissions in `keychain-ux-helpers.test.mjs` and browser checks.
- [x] 1.4 Add named destination and confirmation for ambiguous input. Test front and all back modes, 3D presets, cancel, rapid reselection, delayed permission across A/B, reset and unmount. Assert one processing pass, correct blob release and no duplicate GA4/Umami events.

## 2. Shared recovery

- [x] 2.1 Propagate typed geometry failures through worker and hook. Test disconnected, blank, source, timeout and generic failures with existing geometry fixtures. Verify retry runs the correct step and no contour math changes.
- [x] 2.2 Keep effective artwork visible through both preview branches. Verify one error, no contradictory guidance, frame or replacement fallback, no stale contour and no stale export after switching variants.
- [x] 2.3 Use the existing revision and blocker checks for recovery actions. Prove cancelled or superseded work cannot change the design, emit success or revoke retained media.

## 3. Export and reload

- [x] 3.1 Prepare bounded media inside cached uploads. Test actual encoded bytes with the server validator for 3000 × 4000 JPEG, alpha PNG, large generated PNG, failed encodes and retry. Check disclosure, deduplication, original/processed and custom-back eligibility.
- [x] 3.2 Exercise mocked save → hydrate → re-export with faint alpha 8–15 and 16–127, EXIF, asymmetric artwork and CDN fallback. Compare registration, valid cut, link reuse and zero uploads for proof or pilot. Preserve draft and explain any failure.

## 4. Integration

- [x] 4.1 Check picker/drop/paste in a browser at 360×800, 390×844 and 1366×768 with synthetic disconnected and opaque fixtures. Verify zero editing uploads and no clipboard logging. Track native drag, camera EXIF and mobile clipboard permissions separately.
- [x] 4.2 Run `node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/keychain-*.test.mjs`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit` and `pnpm build:vinext`. Record results separately from pending device checks.
