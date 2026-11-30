# Spec Delta

## MODIFIED Requirements

### Requirement: Preview SEO controls cover static SEO files
Preview deployments SHALL prevent indexing of both HTML pages and static SEO files.

#### Scenario: Crawler requests preview robots or sitemap file
- **WHEN** a crawler requests `/robots.txt` or `/sitemap.xml` on a preview deployment
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow` or is handled by the Worker that adds that header

#### Scenario: Crawler requests the AI discovery file
- **WHEN** a crawler requests `/llms.txt` on a preview deployment
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow`
- **AND** production continues to serve the public file from Static Assets without that preview-only header
