## ADDED Requirements

### Requirement: Local-only dual-face customer proof sheet rendering
The builder SHALL render a local-only dual-face customer proof PNG on an offscreen 2D canvas with front and back views side by side at the same scale across all five back modes, without WebGL dependency, server uploads, or automatic snapshot persistence.

#### Scenario: Dual-face proof renders front and back at identical scale without WebGL or uploads
- **GIVEN** a guest has loaded valid front artwork (and custom back artwork when `backMode` is `"custom"`) on `/builder/keychain`
- **WHEN** the guest opens the customer proof preview modal and downloads the proof PNG across any supported `backMode` (`through-acrylic`, `mirror-front`, `custom`, `white`, or opaque `material`)
- **THEN** the builder renders a landscape PNG on a light neutral `#eef1f5` stage showing both front and back views side by side at the same scale using offscreen 2D rendering with zero WebGL dependency
- **AND** zero media uploads and zero snapshot writes occur during proof preview or download, while existing showcase PNG export (`Xuất PNG`) and `?design=<id>` share links remain unchanged

### Requirement: Truthful proof metadata, INUT branding, and simulation disclosure
The customer proof sheet SHALL display only real values from the active configuration and catalog, label `sizeCm` honestly as a selected reference size pending B02 confirmation, identify hardware as illustrative, and place INUT branding and simulation disclaimers outside the artwork.

#### Scenario: Proof sheet displays factual configuration fields and non-intrusive simulation notice
- **GIVEN** a ready design using a frame or die-cut shape, catalog ring, acrylic material, thickness, and back mode
- **WHEN** the proof sheet is rendered for preview or download
- **THEN** the sheet header displays `INUT Design · Bản duyệt mẫu 2 mặt` and an explicit simulation notice (`ẢNH MÔ PHỎNG TRAO ĐỔI MẪU — KHÔNG DÙNG LÀM FILE IN / CẮT MÁY`) outside the artwork without overlaying a watermark on the artwork
- **AND** the specification block lists only factual active fields (active A/B variant label when comparing, shape/frame or die-cut border, `sizeCm` labeled as `tham khảo, chưa chốt chuẩn thành phẩm B02`, acrylic color and thickness, ring labeled `minh họa`, Vietnamese back-mode label, and local reference/timestamp) with zero pricing, MOQ, production promises, access URLs, or PII

### Requirement: Active-variant isolation, blocker enforcement, and revision-safe proof async flow
The customer proof flow SHALL enforce existing export blockers including demo-sample isolation, restrict preview and download to the active A/B variant, discard stale async renders on revision or variant changes, and emit non-PII analytics only after actual downloads.

#### Scenario: Demo sample or missing artwork blocks proof generation and routes to remediation
- **GIVEN** a guest is viewing the local demo sample, lacks front artwork, lacks `backCustom` in `"custom"` mode, or has pending die-cut geometry
- **WHEN** the guest views or triggers `"Tải bản duyệt 2 mặt"`
- **THEN** the builder blocks proof generation with the inline Vietnamese reason, navigates directly to the matching remediation control on click, and emits zero uploads or analytics events

#### Scenario: Active variant and revision guards prevent stale or cross-variant proof output
- **GIVEN** a guest has both `Phương án A` and `Phương án B` active and switches variants or edits configuration while proof rendering is in flight
- **WHEN** the earlier async render resolves after the revision or active variant changed
- **THEN** the builder discards the stale render result without mixing artwork or specs across variants, discloses the active variant in the proof modal, and records `keychain_export` with `variant: "customer-proof"` only on completed real-artwork downloads without duplicating GA4 and Umami events

### Requirement: Accessible preview-first customer proof entry across desktop and mobile
The builder SHALL place the `"Tải bản duyệt 2 mặt"` action in Panel 05 on desktop and the natural document-flow export area on mobile, preserving the five-panel desktop order, 60vh mobile preview, <=48vh Bottom Sheet, absence of a fixed sticky footer, and >=44×44 CSS px touch targets.

#### Scenario: Desktop and mobile layouts remain uncluttered and keyboard accessible with proof entry
- **GIVEN** a guest opens `/builder/keychain` on desktop (`1440×900`, `1024×768`) or mobile (`390×844`, `360×800`)
- **WHEN** the guest opens, inspects, and closes the customer proof modal via touch or keyboard
- **THEN** the desktop five-panel sidebar order (`01` through `05`), mobile `60vh` preview, `<= 48vh` Bottom Sheet, and absence of a fixed sticky footer remain intact with zero horizontal page overflow
- **AND** primary mobile proof controls meet `>= 44×44` CSS px touch targets and readable contrast across modal surfaces
