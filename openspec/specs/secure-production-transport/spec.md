# secure-production-transport Specification

## Purpose

Keep production pages and APIs on an encrypted canonical origin so browser integrations, CORS policy, and customer data do not depend on the referrer's scheme.

## Requirements

### Requirement: Production HTTP traffic is canonicalized to HTTPS
Production requests received over HTTP for the apex domain SHALL receive a permanent redirect to the equivalent HTTPS URL without running page or API business logic.

#### Scenario: Checkout is opened over HTTP
- **WHEN** a client requests `http://inutdesign.com/checkout/lighters`
- **THEN** the response redirects permanently to `https://inutdesign.com/checkout/lighters`
- **AND** the client reaches checkout under the canonical HTTPS origin before fetching Sanity data

#### Scenario: An order API is called over HTTP
- **WHEN** a client submits a request to `http://inutdesign.com/api/orders/lighters`
- **THEN** the response redirects permanently to the HTTPS equivalent before accepting or processing an order
- **AND** the redirect response does not persist an order

#### Scenario: Creativa commerce APIs are called over HTTP
- **WHEN** a client submits to `http://inutdesign.com/api/creativa/quote` or `http://inutdesign.com/api/creativa/orders`
- **THEN** transport enforcement redirects or rejects the request before quote/order business validation runs
- **AND** the response is not a business-validation result such as `EMPTY_CART` or `INVALID_CAPABILITY`
- **AND** no quote intent or order is created

### Requirement: Production HTTPS responses advertise secure transport
Production HTML and API responses SHALL advertise the configured canonical HTTPS origin and SHALL include the applicable transport-security header after a request has reached HTTPS.

#### Scenario: Secure checkout is served
- **WHEN** checkout is requested from `https://inutdesign.com`
- **THEN** the response is served from the HTTPS apex origin
- **AND** the response includes the project's transport-security policy without exposing customer data in URL parameters

### Requirement: Browser write requests must match the canonical origin
Production browser write endpoints SHALL accept only the exact configured origin, including scheme, host, and port, and SHALL NOT treat a plain-HTTP origin as same-origin merely because its host matches.

#### Scenario: An HTTP same-host origin submits an API request
- **WHEN** a browser sends `Origin: http://inutdesign.com` to a production write endpoint
- **THEN** the endpoint rejects the request before route business logic
- **AND** it does not treat the request as same-origin solely because the host is `inutdesign.com`

#### Scenario: The canonical HTTPS origin submits an API request
- **WHEN** a browser sends `Origin: https://inutdesign.com` to a production write endpoint
- **THEN** the origin guard permits the request to continue when its other request checks pass
- **AND** the rule also preserves explicitly configured development and preview origins

### Requirement: Deployment verification covers direct HTTP entry
The release evidence for production SHALL verify direct HTTP entry for both a page and the order API rather than relying only on HTTPS smoke checks.

#### Scenario: Production release smoke test runs
- **WHEN** a release checks the production HTTP apex origin
- **THEN** the checkout response is a permanent HTTPS redirect with an equivalent path
- **AND** the lighter order API does not return an application success response over HTTP
