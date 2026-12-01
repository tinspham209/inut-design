# Spec Delta

## MODIFIED Requirements

### Requirement: Public static files bypass Worker execution
Cloudflare SHALL serve eligible public files, including discovery files (`/robots.txt`, `/sitemap.xml`, and `/llms.txt`), directly from Static Assets without invoking the application Worker.

#### Scenario: Client requests a public image or data file
- **WHEN** a client requests a deployed static file such as an image, font, model, script, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, or `/search-index.json`
- **THEN** Cloudflare serves the file from Static Assets without invoking the application Worker

#### Scenario: Static file shares a URL prefix with an application page
- **WHEN** a client requests an HTML route or API route under a prefix that also contains public files, including `/creativa/`, `/services/`, or `/policies-terms/`
- **THEN** the application route still reaches the Worker and retains its application behavior and response headers

## REMOVED Requirements

### Requirement: Preview SEO controls cover static SEO files
**Reason**: Production deployments are local-only, Cloudflare `previewUrls` are disabled (`previewUrls: false`), and the `DEPLOYMENT_CHANNEL=preview` / `PREVIEW_SITE_URL` deployment channel has been retired from build, Worker, and release configurations.
**Migration**: Rely on production canonical host gates (`https://inutdesign.com` enforced in `public/sitemap.xml`, `public/robots.txt`, and `public/search-index.json` with preview hostnames rejected) and private-route `X-Robots-Tag: noindex, nofollow` headers in `next.config.js`.
