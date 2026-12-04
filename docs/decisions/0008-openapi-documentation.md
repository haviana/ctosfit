# ADR 0008: Generated OpenAPI documentation

- Status: Accepted
- Date: 2026-12-04

## Context

`docs/api/openapi.yaml` is an authored contract sketch. The running API did not publish a generated document, so Swagger UI could not follow the controllers, including bearer authentication. The API is also deployed to a shared development host. A documentation UI that is on by default would expose the route map without authentication.

## Decision

Use springdoc-openapi 3.2.1 (`springdoc-openapi-starter-webmvc-ui`). That release is built on Spring Boot 4.2.0. The app module owns generation, the bearer security scheme, and exposure. HTTP adapters may declare a tag and an operation summary. Domain and application code do not depend on OpenAPI types.

`CTOSFIT_OPENAPI_ENABLED` defaults to false and sets `ctosfit.openapi.enabled`. springdoc's API document and Swagger UI follow that same property. The `local` profile sets it to true. Spring Security permits `/v3/api-docs`, `/v3/api-docs.yaml`, `/v3/api-docs/**`, `/swagger-ui.html`, and `/swagger-ui/**` only when the property is true. Otherwise those paths are denied.

The security scheme is HTTP bearer JWT, named `bearerAuth`. It matches local HS256 tokens and OIDC resource-server tokens. Public sign-in, account-invite acceptance, and invite preview opt out of the scheme. The document does not contain signing secrets or client secrets.

## Consequences

- Local Swagger UI: http://localhost:8080/swagger-ui.html
- OpenAPI JSON: http://localhost:8080/v3/api-docs
- OpenAPI YAML: http://localhost:8080/v3/api-docs.yaml
- Production and the Render development service keep the endpoints off unless an operator sets `CTOSFIT_OPENAPI_ENABLED=true`.
- `docs/api/openapi.yaml` is not generated from the controllers and can drift from the running document.
- A Spring Boot upgrade needs the matching springdoc 3.x line. Spring Boot 4.2 uses springdoc 3.2.x.

## Alternatives

- Keep only the hand-written YAML. It does not track controller changes and does not provide Swagger UI.
- springdoc 2.x targets Spring Boot 3, not 4.2.
- Default the UI on and disable it with a production profile. A missed profile would publish the route map. Default off fails closed.
