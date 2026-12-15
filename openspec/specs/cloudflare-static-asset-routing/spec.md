# cloudflare-static-asset-routing Specification

## Purpose

Public files are served efficiently from Cloudflare Static Assets with predictable browser caching, while dynamic application behavior, privacy headers, and preview indexing protections remain available.

## Requirements

### Requirement: Public static files bypass Worker execution
Cloudflare SHALL serve eligible public files, including discovery files (`/robots.txt`, `/sitemap.xml`, and `/llms.txt`), directly from Static Assets without invoking the application Worker.

#### Scenario: Client requests a public image or data file
- **WHEN** a client requests a deployed static file such as an image, font, model, script, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, or `/search-index.json`
- **THEN** Cloudflare serves the file from Static Assets without invoking the application Worker

#### Scenario: Static file shares a URL prefix with an application page
- **WHEN** a client requests an HTML route or API route under a prefix that also contains public files, including the legacy storefront asset prefix `/creativa/`, `/services/`, or `/policies-terms/`
- **THEN** the application route still reaches the Worker and retains its application behavior and response headers

#### Scenario: Legacy asset or storefront path is requested
- **WHEN** a client requests an existing public image or a moved storefront page under `/creativa`
- **THEN** the existing image remains served by Static Assets at its published URL, while the page request reaches the application redirect to its Skin destination.

### Requirement: Static file caching is explicit
Eligible static files SHALL receive explicit browser cache headers through the Static Assets response configuration.

#### Scenario: Browser requests a cacheable static asset
- **WHEN** a browser requests an eligible immutable or versioned static file
- **THEN** the Static Assets response includes the configured public cache lifetime and immutable directive where appropriate

#### Scenario: Static cache rules overlap
- **WHEN** multiple header rules match an asset
- **THEN** its response has one coherent Cache-Control policy, with immutable reserved for versioned assets

### Requirement: Non-deployable files are excluded from public assets
Repository metadata and documentation that are not site content SHALL NOT be included in the deployed public asset bundle, while files required by browser tests SHALL remain available.

#### Scenario: Asset bundle is built
- **WHEN** the public asset bundle is assembled
- **THEN** `.DS_Store` and `public/keychain/connectors/README.md` are excluded and `public/keychain/fixtures/` remains included
