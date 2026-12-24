# Proposal

## Why

Phase 5 (`add-keychain-internal-workshop-pilot-export`, commit `10e8081`) delivered a local-only, self-verified `INTERNAL_DRAFT_ONLY` pilot ZIP export behind `?pilot=1` so INUT workshop staff can test importing flat `mm` cutlines and 300 DPI print/white-mask layers into UV RIP and laser software. However, the codebase currently has no structured evidence contract for the 13 physical workshop blockers (`B01–B13`), no fail-closed rollout gate preventing misconfigured environment flags from exposing unapproved production export to public customers, no single-step environment kill-switch to disable pilot/rollout cleanly, and no repeatable physical workshop sign-off runbook or synthetic test-pack generator — while **0/13** physical factory sign-off items have real workshop evidence today.

Phase 6 (`prepare-keychain-production-rollout-gate`) completes the **Production Rollout Gate & Physical Factory Sign-Off Readiness** layer so the engineering system reaches an honest, auditable **`READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`** state — keeping `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT` locked at `unapproved-draft` (`B01–B13` pending, zero fabricated evidence), proving fail-closed gating and one-step kill-switch rollback in both unit and browser verification, bundling the workshop sign-off checklist and repeatable 5-case test-pack generator, disclosing rollout gate status cleanly inside `?pilot=1`, and closing the three non-blocking Low observations from Phase 5 independent review.

## What Changes

- **Structured `B01–B13` evidence contract & `approvedVariants` boundary (`data/keychain/workshopRollout.ts`):**
  - Preserves `DEFAULT_KEYCHAIN_WORKSHOP_PROFILE_DRAFT` in `data/keychain/workshopProfiles.ts` unchanged (`id: "inut-acrylic-standard-draft"`, `revision: "draft-v1"`, `approval: "unapproved-draft"`, `unresolvedBlockers: ["B01".."B13"]`).
  - Adds a pure, zero-dependency rollout contract module defining all 13 blockers `B01–B13` grouped into 4 domains (`geometry`, `raster-ink`, `cutter-format`, `rollout-signoff`) with strict `WorkshopBlockerEvidence` validation (valid ISO date, non-empty non-placeholder `operatorSignOff`, `ownerSignOff`, `softwareAndVersion`, `measurementSummary`, and PII-free internal `evidenceRef`) plus `approvedVariants` scope (`[]` in draft).
  - Ships `DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT` with **`0/13` verified (`B01–B13` all `pending`, `evidence: null`)**, `approval: "unapproved-draft"`, and zero fabricated measurements or factory sign-offs. Positive-path tests use isolated test-only fixtures inside unit test files and never promote fixtures into runtime data.
- **Five-layer Fail-Closed Rollout Gate & Variant Proof-Only Downgrade (`evaluateProductionRolloutGate`, `evaluateVariantRolloutEligibility`):**
  - Pure evaluator requiring simultaneous satisfaction of valid `"approved-profile"` env mode, all 13/13 `B01–B13` verified with valid non-placeholder/non-PII evidence, `profile.approval === "approved"`, and `profile.unresolvedBlockers.length === 0`.
  - Unknown or malformed env values fail closed to `"off"`. Misconfiguring env to `"approved-profile"` against an unapproved or incomplete profile fails closed (`LOCKED_PENDING_FACTORY_SIGN_OFF`, `misconfiguredEnvFallback: true`, `productionExportAllowed: false`) so public customer routes never expose production export.
  - Even for a future approved profile, any configuration outside `approvedVariants` or referencing an `unapproved-demo` catalog entry automatically downgrades to `proof-only` via `evaluateVariantRolloutEligibility`.
- **Single-variable Reversible Feature Flag & One-Step Kill-Switch (`NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE`):**
  - Supports `"off" | "internal-pilot" | "approved-profile"` passed statically in client bundles following the `NEXT_PUBLIC_KEYCHAIN_3D_PBR_ENABLED` pattern (`hardware3d.ts`) and documented in `.env.example`.
  - Unset/empty defaults to `"internal-pilot"` (preserving Phase 5 `?pilot=1` compatibility while keeping default customer routes `/builder/keychain` and `/builder/keychain?design=<id>` 100% free of pilot UI and at `0 KB` initial pilot bytes).
  - Setting `"off"` acts as an immediate one-step kill-switch that disables both production export and `?pilot=1` internal pilot UI (`pilotModeEnabled === false`, `0 KB` pilot chunks) without affecting 2D/3D preview, 6 showcase PNGs, Customer Proof, `?design=<id>`, `?legacy3d=1`, A/B comparison, or cart (`inut-lighters-cart`).
  - No environment variable or URL query parameter can bypass the `B01–B13` fail-closed gate.
- **Workshop Physical Sign-Off Runbook, Checklist & Repeatable 5-Case Test-Pack Generator:**
  - Adds `docs/keychain-workshop-signoff-checklist.md` covering laser SVG import verification (`RDWorks`/`LightBurn`/`CorelDRAW` — `B04, B08, B12`), UV RIP raster/white-mask registration (`B05, B06, B10`), physical UV+laser caliper measurements, ring fitting, asymmetric front/back reading (`B01, B02, B03, B07, B09`), the `B01–B13` operator/owner sign-off table, explicit `PENDING` status for physical mobile devices (`iOS Safari`, `Android Chrome`), and one-step kill-switch/rollback incident runbook.
  - Adds `scripts/generate-keychain-workshop-test-pack.mjs` to deterministically generate and self-verify (`verifyPilotZipArchive` `5/5` pass) five synthetic INUT test-pack ZIPs (die-cut alpha+white+semi-alpha, non-zero `viewBox` `heart` frame + asymmetric `custom` back, `backMode: "white"`, `backMode: "mirror-front"`, and Variant B A/B) **strictly under gitignored `test-results/keychain-workshop-test-pack/`** (never committed, never placed in `public/`).
- **Compact Two-Tier Progressive-Disclosure Rollout Status inside `?pilot=1` only:**
  - Default customer routes and kill-switch `"off"` render zero rollout/pilot elements and download `0 KB` of `pilot/*` bundles.
  - Only when `?pilot=1` is permitted by the rollout gate: `TechnicalInspectionPanel` adds a concise 1-line rollout status summary inside the existing Pilot card (preserving mobile Bottom Sheet `<= 48vh`, `>= 44×44` CSS px targets, `0` overflow), and `InternalPilotExportDialog` adds a Fail-Closed Gate status block with a collapsed-by-default toggle (`aria-expanded`, `minHeight: 44`, `textTransform: "none"`, `0` `<canvas>`, WCAG AA `>= 4.5:1`) revealing the 4 blocker groups (`0/13 B01–B13` pending).
- **Additive Backward-Compatible `manifest.json` (`schemaVersion: 1`) & Phase 5 Low Follow-Ups:**
  - Keeps `manifest.json` at `schemaVersion: 1` (`INTERNAL_DRAFT_ONLY`, `unapproved-draft`, `operatorReviewRequired: true`, `B01–B13`) and adds an additive `rolloutGate` summary object validated for consistency in `verifyPilotZipArchive` (`productionExportAllowed === false` whenever unapproved).
  - Resolves all three non-blocking Low observations from Phase 5 `review-r1.md`:
    1. `pilot/manifest.ts`: branch `readme.txt` description of `print/white-mask.png` by `whiteMaskFront.mode` (`solid-fill-backing-draft` vs `artwork-alpha`).
    2. `pilot/buildPilotPackage.ts`: guard `manifest.files[]` in `verifyPilotZipArchive` with a `Set<string>` rejecting duplicate `listed.path` entries on tampered archives.
    3. `pilot/printLayers.ts`: compute `eligibleAreaMask` (`cut silhouette - hole`) for both `artwork-alpha` and `solid-fill-backing-draft` so `manifest.json` `coveragePercent` matches Phase 4 `whiteMask.ts` while leaving output mask pixels untouched.
  - Conditionally cleans up the two redundant dynamic imports (`dimensions.ts`, `preflight.ts`) in `KeychainBuilder.tsx` only if measured build output proves initial customer route chunk size does not increase and `defaultCustomerInitialPilotBytes === 0`.
- **Honest Exit State & Explicit Non-Goals:**
  - Targets **`READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`** (engineering package ready and awaiting physical operator/owner measurement & sign-off), retaining `pendingPhysicalBlockers: ["B01".."B13"]` and `pendingPhysicalDevices: ["iOS Safari", "Android Chrome"]`.
  - Explicitly excludes fabricating workshop measurements/sign-offs, promoting `unapproved-draft` to `approved`, enabling public production export, modifying `earRadiusMm = 5` or `public/keychain/frames/*`, adding PSD/DXF/gloss/full-bleed/server ZIP upload/CMS/AI/pricing/MOQ/checkout/accounts/analytics events, or deploying to Cloudflare.

## Capabilities

### New Capabilities

- *(None — all new rollout-gate requirements extend the existing `keychain-preview-experience` capability without duplicating Phase 1–5 specs or changing media upload or CMS snapshot contracts.)*

### Modified Capabilities

- `keychain-preview-experience`: Add fail-closed `B01–B13` workshop rollout-gate evaluation and variant `proof-only` downgrade, single-variable reversible feature-flag and one-step kill-switch (`NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE`), compact `?pilot=1`-only progressive-disclosure rollout status UI, additive `schemaVersion: 1` `manifest.json` rollout-gate metadata plus Phase 5 Low self-verification/readme/mask-coverage fixes, and repeatable physical factory sign-off runbook and gitignored 5-case test-pack generation terminating honestly at `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`.

## Impact

- **New modules, docs, scripts & tests:**
  - `data/keychain/workshopRollout.ts` — pure `B01–B13` evidence schema, `DEFAULT_KEYCHAIN_ROLLOUT_PROFILE_DRAFT`, `resolveProductionRolloutMode`, `evaluateProductionRolloutGate`, and `evaluateVariantRolloutEligibility` (decoupled from `components/keychain-builder/pilot/*`).
  - `docs/keychain-workshop-signoff-checklist.md` — structured physical factory sign-off runbook, `B01–B13` measurement/sign-off checklist, `PENDING` physical device log, and one-step kill-switch/rollback incident procedure.
  - `scripts/generate-keychain-workshop-test-pack.mjs` — repeatable 5-case synthetic INUT workshop test-pack generator writing exclusively to gitignored `test-results/keychain-workshop-test-pack/` with automatic `verifyPilotZipArchive` validation.
  - `scripts/tests/keychain-rollout-gate.test.mjs` — unit/contract test suite covering draft `0/13` invariants, fail-closed gating (missing/duplicate/placeholder/PII evidence, misconfigured/unknown env), kill-switch `"off"`, isolated test-only positive-path & variant `proof-only` downgrade, and all three Phase 5 Low fixes.
- **Minimal scoped updates:**
  - `.env.example` — documents `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE`.
  - `components/keychain-builder/KeychainBuilder.tsx` — wires static env mode + `evaluateProductionRolloutGate` + kill-switch `"off"` gating for `?pilot=1` while preserving `0 KB` initial customer pilot bytes (and conditional cleanup of redundant `dimensions.ts`/`preflight.ts` dynamic imports only if chunk size does not increase).
  - `components/keychain-builder/inspection/TechnicalInspectionPanel.tsx` — concise 1-line rollout status inside the `?pilot=1` Pilot card.
  - `components/keychain-builder/pilot/InternalPilotExportDialog.tsx` — Fail-Closed Gate summary + collapsed-by-default 4-group `B01–B13` disclosure (`minHeight: 44`, `textTransform: "none"`, `0` `<canvas>`, WCAG AA `>= 4.5:1`).
  - `components/keychain-builder/pilot/types.ts`, `manifest.ts`, `buildPilotPackage.ts`, `printLayers.ts` — additive `rolloutGate` block in `manifest.json` (`schemaVersion: 1`) + 3 Phase 5 Low fixes.
  - `scripts/tests/keychain-pilot-export.test.mjs` & `scripts/test-keychain-browser.mjs` — regression coverage for `rolloutGate`, kill-switch `"off"`, and fail-closed env verification.
- **Frozen files & contracts preserved with zero diff:**
  - `components/keychain-builder/types.ts`, `utils/keychain/requestFingerprint.ts`, `utils/keychain/snapshotConfig.ts`, `api-client/keychain.ts`, `data/keychain/catalog.ts`, `data/keychain/workshopProfiles.ts`, `components/keychain-builder/render/*`, `CustomerProofDialog.tsx`, `ExportDialog.tsx`, `geometry/dieCut.ts`, `inspection/preflight.ts`, `public/keychain/frames/*`, `public/keychain/3d/*`, `store/` (`inut-lighters-cart`), `utils/keychainAnalytics.ts`, `package.json` (`0` new dependencies).
