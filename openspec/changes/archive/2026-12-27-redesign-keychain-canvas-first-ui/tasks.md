# Tasks — Canvas-first UI

## 1. P0 entry and action selection

- [x] 1.1 Capture a synthetic baseline before layout changes using `agent-browser` at 360×800, 390×844 and 1366×768. Record entry, both recovery branches, both editors and ready state with CTA bounds, overflow and target sizes.
- [x] 1.2 Derive actions from the design table and existing blockers. Add tests for samples, hydration failure, missing custom back, opaque frame vs die-cut, editing over an old error, waiting, invalid result, retry and ready. Assert at most one primary action and no stale download.
- [x] 1.3 Wire the compact route layout and “Thêm” menu. Verify normal site chrome outside the keychain page, A/B creation, switch, comparison, delete, backdrop, inspection and reset. Check focus restoration when the trigger disappears.

## 2. P0 editing and export

- [x] 2.1 Build the single view row and separate face-labeled alignment controls. Verify 3D presets leave the active editing and export face unchanged, die-cut front pan/zoom stays locked and frame/custom-back controls remain usable. Test WebGL initialization failure, context loss and retry without losing edits.
- [x] 2.2 Implement five tabs, mobile collapse, safe-area action row and a desktop footer outside the scrolling controls. Replace obsolete fixed-panel and 60vh/48vh assertions in affected render, proof and inspection tests. Verify 44 × 44 CSS px mobile targets, full 3–10 cm choices, mm vs px, “Viền cắt” and untruncated “Xanh dương”.
- [x] 2.3 Route the chooser to the existing showcase and proof dialogs. Verify disclosure, manual link copy, local proof, revision changes, cancel and focus return. Test pilot hidden when either gate is absent and isolated inside inspection when enabled. Check single GA4/Umami emission per tracked action with no new pilot events.

## 3. P1 polish and integration

- [x] 3.1 Refine spacing, typography and grid. Check text contrast ≥4.5 to 1 across all three backdrops, non-color cues, Tab/Escape, reduced motion, A/B and visible focus.
- [x] 3.2 Repeat the baseline matrix and inspect the 900 px transition, 1024×768 and 1440×900. Assert no page overflow, hidden or obscured actions, clipped desktop CTA, covered handles or lost lug. Check keyboard and safe-area behavior. Mark physical iOS, Android and in-app WebViews pending unless exercised.
- [x] 3.3 Run `node --import ./scripts/register-typescript-loader.mjs --test scripts/tests/keychain-*.test.mjs`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit` and `pnpm build:vinext`. Record results separately from pending device checks. Run `pnpm regression:safe` and record the integrated results.
