# Spec Delta

## MODIFIED Requirements

### Requirement: Product artwork remains source-faithful

The production system SHALL use approved INUT Skin product images as the visual source of truth and SHALL preserve the pattern, palette, proportions, crop intent, and recognizable details of each design. Generative tools MUST provide backgrounds, lighting, staging, or layout support without redesigning the product artwork.

#### Scenario: Approved product image is available

- **WHEN** a team member creates an asset from an approved INUT Skin design
- **THEN** the output SHALL show the same artwork without added symbols, characters, logos, colors, or altered pattern layout

#### Scenario: Generation changes the design

- **WHEN** a generated result changes, invents, or obscures the approved artwork
- **THEN** the result SHALL be rejected and the generation SHALL be repeated from the approved source

### Requirement: Product and claim information is evidence-backed

Product names, supported MacBook models, coverage choices, application instructions, and marketing claims SHALL come from authoritative product data or approved operating guidance. Unverified durability, adhesion, removability, delivery, price, minimum-order, or material claims MUST NOT be added to visual assets.

#### Scenario: A model or coverage label is added

- **WHEN** an asset displays supported models or coverage options
- **THEN** the labels SHALL match the current approved INUT Skin catalog data

#### Scenario: A claim has no approved source

- **WHEN** proposed copy makes a production or durability claim without evidence
- **THEN** the claim SHALL be removed or replaced with neutral guidance before publication

### Requirement: Shopee assets inherit the approved Creativa visual language

Shopee imagery SHALL adapt the approved INUT Skin marketing grid's cream, muted blush, pale-sage, deep-brown, serif-italic editorial, pill-label, and print-card language while maintaining Shopee-specific product clarity. It SHALL not reproduce a competitor shop's colors, mascot, interface, logo, or layout verbatim.

#### Scenario: A storefront banner is designed

- **WHEN** a new banner or category asset is based on the INUT Skin marketing reference
- **THEN** the result SHALL use the approved color and typography direction while remaining visibly distinct from the referenced competitor shop

#### Scenario: A competitor reference is introduced

- **WHEN** a competitor image is used during ideation
- **THEN** it SHALL inform commerce structure only and SHALL not contribute copied branding or protected presentation
