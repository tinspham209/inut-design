## ADDED Requirements

### Requirement: Fail-closed B01–B13 workshop rollout gate and variant proof-only fallback
The builder SHALL evaluate production rollout readiness fail-closed against a structured `B01–B13` evidence contract and profile approval state, SHALL keep the shipped draft profile locked at `unapproved-draft` (`0/13` verified) without fabricated workshop evidence, SHALL block public production export if any requirement is unmet regardless of env mode, and SHALL downgrade unapproved or demo variants to proof-only.

#### Scenario: Missing, placeholder, or unapproved B01–B13 evidence fails closed regardless of env mode
- **GIVEN** the default shipped draft rollout profile (`approval: "unapproved-draft"`, `0/13` verified `B01–B13` blockers) or any profile missing even one `B01–B13` record, duplicating a blocker ID, containing incomplete/placeholder/PII/public-URL evidence fields, or carrying non-empty `unresolvedBlockers`
- **WHEN** rollout readiness is evaluated under any environment mode—including a misconfigured `"approved-profile"` or an unknown/malformed mode value
- **THEN** the rollout gate fails closed (`productionExportAllowed: false`), reports the exact blocking `B01–B13` identifiers and locked state, and prevents any production export controls from appearing on default customer routes
- **AND** no shipped runtime file or profile promotes `unapproved-draft` to `approved` or fabricates workshop caliper measurements, RIP/laser software versions, or operator/owner signatures

#### Scenario: Only a completely verified approved profile enables approved-variant production export while downgrading unapproved variants
- **GIVEN** an isolated test-only approved profile fixture containing `approval: "approved"`, zero `unresolvedBlockers`, and all `13/13` `B01–B13` blockers marked `verified` with valid non-placeholder, non-PII physical evidence records under `"approved-profile"` mode
- **WHEN** rollout and variant eligibility are evaluated for a configuration inside `approvedVariants` versus a configuration outside `approvedVariants` or referencing an `unapproved-demo` catalog entry
- **THEN** only the approved configuration passes variant rollout eligibility while every unapproved or demo variant automatically downgrades to `proof-only` without blocking customer preview, showcase PNG, or dual-face customer proof flows

### Requirement: Single-variable reversible rollout feature flag and one-step kill-switch
The builder SHALL control rollout visibility via `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` (`"off"`, `"internal-pilot"`, `"approved-profile"`), SHALL fail closed to `"off"` on unknown values, SHALL default to `"internal-pilot"` when unset while keeping default customer routes clean, SHALL enforce `"off"` as a one-step kill-switch hiding `?pilot=1`, and SHALL never allow any flag or query parameter to bypass the `B01–B13` gate.

#### Scenario: Setting the rollout switch to `"off"` acts as a one-step kill-switch without breaking customer flows
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` is set to `"off"` (or an unrecognized value)
- **WHEN** a user opens `/builder/keychain`, `/builder/keychain?design=<id>`, or `/builder/keychain?pilot=1`
- **THEN** all pilot and production export badges, cards, rollout status blocks, and dialogs are hidden and zero `pilot/*` chunks are loaded
- **AND** existing 2D/3D preview, six showcase PNG exports, dual-face customer proof, `?design=<id>` hydration, `?legacy3d=1`, A/B comparison, analytics contracts, and `inut-lighters-cart` remain completely intact

#### Scenario: Unset or `"internal-pilot"` keeps default customer routes clean while gating `?pilot=1` safely
- **GIVEN** `NEXT_PUBLIC_KEYCHAIN_PRODUCTION_ROLLOUT_MODE` is unset or `"internal-pilot"`
- **WHEN** a guest opens default `/builder/keychain` or `/builder/keychain?design=<id>` versus an internal operator opening `/builder/keychain?pilot=1`
- **THEN** default customer routes render zero pilot or rollout UI and load zero initial `pilot/*` bundle bytes
- **AND** `/builder/keychain?pilot=1` remains strictly `INTERNAL_DRAFT_ONLY` (`unapproved-draft`) with zero uploads, zero CMS writes, zero new analytics events, and zero bypass of the `B01–B13` gate

### Requirement: Internal-only progressive-disclosure rollout gate status
When `?pilot=1` is permitted by the rollout switch, the builder SHALL disclose the current fail-closed rollout state and `B01–B13` physical sign-off progress via compact two-tier progressive disclosure inside the internal inspection and pilot export surfaces while preserving mobile Bottom Sheet height (`<= 48vh`), `>= 44×44` CSS px primary touch targets, zero horizontal overflow, zero dialog `<canvas>` elements, WCAG AA `>= 4.5:1` contrast, and strict prohibition of factory-ready claims.

#### Scenario: Internal `?pilot=1` surfaces compact rollout progress without crowding mobile or desktop layouts
- **GIVEN** an internal operator opens `/builder/keychain?pilot=1` on desktop (`1440×900`, `1024×768`), tablet (`768×1024`), or mobile (`390×844`, `360×800`) across Dark, Neutral, and Light stage backdrops
- **WHEN** the operator opens `"Kỹ thuật (nháp)"` and then opens and toggles the rollout-status details inside the pilot export dialog
- **THEN** the technical inspection pilot card displays a concise single-line rollout status (`0/13 B01–B13` pending physical factory sign-off and active mode) without exceeding the mobile `<= 48vh` Bottom Sheet budget or causing horizontal overflow
- **AND** the pilot export dialog displays a fail-closed gate status summary with a collapsed-by-default accessible toggle (`aria-expanded`, `>= 44×44` CSS px target, natural casing) listing the four `B01–B13` blocker groups, zero `<canvas>` elements, WCAG AA `>= 4.5:1` contrast, and zero `"Sẵn sàng in"` or `"Đạt chuẩn máy cắt"` wording

### Requirement: Backward-compatible rollout metadata and hardened pilot archive integrity
The pilot ZIP package SHALL keep `manifest.json` at `schemaVersion: 1` with additive `rolloutGate` metadata verified consistently, SHALL describe `print/white-mask.png` per active white-mask mode in `readme.txt`, SHALL compute `artwork-alpha` `coveragePercent` over the cut-silhouette-minus-hole denominator without altering mask pixels, and SHALL reject duplicate `manifest.files[].path` entries during self-verification.

#### Scenario: Pilot package self-verification enforces rollout consistency, mode-accurate readme wording, silhouette coverage denominator, and unique manifest paths
- **GIVEN** an eligible design exported through `/builder/keychain?pilot=1` across `artwork-alpha` modes and `backMode: "white"` (`solid-fill-backing-draft`), as well as a tampered archive containing duplicate `manifest.files[].path` entries
- **WHEN** the pilot package is generated and verified by programmatic ZIP self-verification
- **THEN** `manifest.json` remains `schemaVersion: 1` with additive `rolloutGate` metadata matching `productionExportAllowed: false` while unapproved, `readme.txt` describes `print/white-mask.png` as solid-fill backing minus the `Ø4 mm` hole when `backMode` is `"white"` (rather than alpha threshold `16`), and `artwork-alpha` `coveragePercent` uses the cut-silhouette-minus-hole denominator matching Phase 4 `whiteMask` analysis with unchanged output PNG mask pixels
- **AND** self-verification fails deterministically if a hand-crafted or tampered ZIP duplicates any `listed.path` inside `manifest.files[]` or declares `rolloutGate.productionExportAllowed: true` alongside an unapproved draft status

### Requirement: Repeatable physical factory sign-off runbook and gitignored synthetic test-pack
The repository SHALL provide a structured workshop physical sign-off runbook covering every `B01–B13` blocker, explicit `PENDING` physical mobile device verification (`iOS Safari`, `Android Chrome`), and one-step kill-switch/rollback procedures, paired with a repeatable script generating five self-verified synthetic INUT workshop test-pack ZIP archives strictly under gitignored `test-results/` so the milestone terminates honestly at `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF`.

#### Scenario: Generating the workshop test-pack produces five verified archives strictly under gitignored `test-results/`
- **GIVEN** an operator or engineer runs the workshop test-pack generator script and reviews the sign-off runbook
- **WHEN** generation completes
- **THEN** five deterministic synthetic INUT pilot ZIP archives (die-cut alpha+white+semi-alpha, non-zero `viewBox` fixed frame with asymmetric custom back, white-backing mode, mirror-front mode, and Variant B A/B comparison) plus a summary checklist are written strictly under gitignored `test-results/` (never `public/` or tracked git paths) and all five pass programmatic ZIP self-verification
- **AND** the runbook and project handoff state record `READY_FOR_PHYSICAL_FACTORY_SIGN_OFF` with explicit `pendingPhysicalBlockers` (`B01–B13`) and `pendingPhysicalDevices` (`iOS Safari`, `Android Chrome`) without claiming completed factory sign-off or opening public production export
