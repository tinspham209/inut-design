# keychain-snapshot-cms Specification

## Purpose

Defines the canonical snapshot allowlist contract, idempotent snapshot persistence and read hydration, quick-open builder link derivation, production-prioritized read-only CMS presentation, and Studio document action guards for immutable keychain design snapshots.

## Requirements

### Requirement: Studio quick-open link derived from snapshot identifier
The CMS document view for a keychain design snapshot SHALL display a read-only quick-open builder link at the top of the document derived deterministically from the `keychainDesign.<uuid>` document identifier without persisting a separate URL field in the database, and SHALL provide actions to open the design in a new browser tab and copy the link to the clipboard.

#### Scenario: Operator opens a valid keychain snapshot in the CMS
- **WHEN** an operator opens a `keychainDesign.<uuid>` document in the CMS
- **THEN** the top-of-document quick-open field displays `<site-origin>/builder/keychain?design=<uuid>` in read-only mode with functional open-in-new-tab and copy-link controls
- **AND** the persisted `keychainDesign` JSON document contains no redundant `builderUrl` property

#### Scenario: Document identifier does not encode a valid snapshot UUID
- **WHEN** the quick-open component renders for a document whose `_id` does not match `keychainDesign.<uuid>`
- **THEN** the open-in-new-tab and copy-link actions render in a disabled state without throwing runtime errors

### Requirement: Canonical snapshot configuration allowlisting
Before persisting or fingerprinting a keychain design snapshot, the system SHALL normalize `config` to an allowlisted canonical payload that preserves `material.thicknessMm` aligned with the builder configuration, strips derived CDN URLs (`url`, `processedUrl`) and unknown properties, and omits `backCustom` whenever `backMode` is not `"custom"`.

#### Scenario: Snapshot persistence preserves material thickness and strips derived URLs
- **WHEN** a valid keychain configuration with `material.thicknessMm`, face `url`/`processedUrl` strings, or transient view/camera properties is normalized for storage
- **THEN** the stored `config` retains `material: { thicknessMm }`, Sanity image asset references, and transform values while omitting `url`, `processedUrl`, and unknown keys

#### Scenario: Unused custom back face is omitted when backMode is not custom
- **WHEN** a valid keychain configuration contains a leftover `backCustom` object while `backMode` is `"through-acrylic"`, `"white"`, `"mirror-front"`, or `"material"`
- **THEN** the persisted canonical `config` omits `backCustom` while retaining `backCustom` when `backMode` is `"custom"`

#### Scenario: Shape fields match the selected shape mode
- **WHEN** a snapshot configuration uses `frame` or `die-cut` shape mode
- **THEN** a `frame` snapshot persists `{ type: "frame", frameId }` and a `die-cut` snapshot persists `{ type: "die-cut", paddingMm, smoothness }`

### Requirement: Canonical configuration idempotency without legacy metadata
Snapshot save requests SHALL enforce idempotency for `keychainDesign.<requestId>` by comparing the canonical fingerprint of the submitted configuration against the canonical fingerprint of the persisted `config`, without persisting or consulting deprecated top-level `requestFingerprint`, `requestId`, `configVersion`, `createdAt`, `frontImage`, or `backImage` fields.

#### Scenario: Equivalent retry returns idempotent replay
- **WHEN** a client resends the same `requestId` with an equivalent keychain configuration
- **THEN** the save endpoint returns HTTP `200` with `{ id: requestId, url: "/builder/keychain?design=<requestId>" }` without mutating the stored document

#### Scenario: Conflicting configuration under existing requestId is rejected
- **WHEN** a client reuses an existing `requestId` with a different canonical configuration
- **THEN** the save endpoint returns HTTP `409` and preserves the original `keychainDesign` document unchanged

### Requirement: Snapshot read hydration for builder preview URLs
When serving a keychain design snapshot by identifier, the read endpoint SHALL hydrate derived `cdn.sanity.io` preview URLs onto stored image faces from their Sanity asset references and return `configVersion` from `config.version` while preserving `config.material.thicknessMm`.

#### Scenario: Persisted snapshot loads into the builder
- **WHEN** a client requests an existing `keychainDesign.<uuid>` snapshot via the read endpoint
- **THEN** the HTTP `200` response returns `configVersion` equal to `config.version`, `config.material.thicknessMm` matching the stored thickness, and derived `cdn.sanity.io` preview URLs on stored image faces

### Requirement: Production-prioritized read-only CMS document layout
The CMS schema for `keychainDesign` SHALL enforce read-only immutability without field validation errors, remove deprecated compatibility fields, hide unused die-cut constants (`paddingMm`, `smoothness`) and empty `processedImage` slots, and order sections from quick-open link to uncollapsed manufacturing specs, laser-cutting settings, and print assets.

#### Scenario: Production operator inspects a saved snapshot in the CMS
- **WHEN** an operator opens a `keychainDesign` document in the CMS
- **THEN** the document is read-only with zero validation warnings, displaying the quick-open link first, followed by uncollapsed two-column manufacturing specs (including uncollapsed `material.thicknessMm`), expanded laser-cutting settings (`paddingMm` and `smoothness` hidden), expanded print-asset faces (`backCustom` hidden unless `backMode` is `"custom"` and `processedImage` hidden when absent) above collapsed two-column transforms, and hidden `version`

### Requirement: Studio creation and mutation action guards
The CMS workspace SHALL hide `keychainDesign` from manual new-document creation menus, suppress duplicate, publish, unpublish, discard-changes, and restore document actions on snapshot records, and retain manual delete access alongside production-summary list previews.

#### Scenario: Studio operator browses and manages snapshot records
- **WHEN** an operator views `keychainDesign` in the CMS Desk tool or global create menu
- **THEN** manual creation of `keychainDesign` documents is unavailable, opened snapshot records expose only manual deletion among document actions, and each list item preview shows the active front artwork (`processedImage` when `useProcessed` is `true`, otherwise `image`) with a subtitle summarizing export status (`Đã xuất` / `Chưa xuất`), size in cm, localized acrylic color, thickness in mm, print sides, and Vietnamese creation timestamp

### Requirement: Background upload collection flag and export options metadata
The `keychainDesign` schema and snapshot persistence endpoint SHALL support a read-only top-level `exported` boolean (`false` for silent background image-intake collection, `true` when the user exports PNG or downloads a 2-sided proof) and a sanitized top-level `exportDetails` object (`format`, `faceMode`, `scope`, `scale`, `pxPerCm`, `proofTheme`, `exportedAt`) without mutating canonical `config` or creating duplicate records for the same uploaded session image.

#### Scenario: Background-collected upload upgrades in place on export without duplicating records
- **WHEN** a user uploads a real image (creating `keychainDesign.<requestId>` with `exported: false`) and later exports a PNG or downloads a 2-sided proof using the same session `requestId`
- **THEN** the save endpoint patches the existing document in place with the latest canonical `config`, `exported: true`, and sanitized `exportDetails` while keeping already-exported (`exported: true`) snapshots immutable against conflicting configs (`409`)
