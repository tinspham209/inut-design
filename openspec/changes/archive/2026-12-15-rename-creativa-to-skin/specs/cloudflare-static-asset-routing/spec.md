# Spec Delta

## MODIFIED Requirements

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
