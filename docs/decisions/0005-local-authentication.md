# ADR 0005: Local accounts behind an authentication provider

- Status: Accepted
- Date: 2026-11-29

## Context

The API already accepts bearer JWTs and maps a `roles` claim onto `BOX_OWNER`, `COACH`, and `ATHLETE`. The deployed web app had no identity provider configured, and the product owner does not want an external OIDC service for the current development environment. Sign-in still has to be replaceable later without spreading JWT or OIDC types through the business modules. Registration must stay invite-only.

## Decision

`CTOSFIT_AUTH_MODE=local|oidc` selects the provider. The default is `local`.

The identity module owns `AuthenticationProvider`, `TokenIssuer`, `TokenVerifier`, and `CurrentUser`. Use cases see an `AuthenticatedUser` and application roles. The app module adapts those ports:

- Local mode stores users in PostgreSQL, hashes passwords with Spring Security's delegating BCrypt encoder, and issues short-lived HS256 tokens signed with `CTOSFIT_AUTH_JWT_SECRET`.
- OIDC mode keeps the existing issuer, JWK set, and audience checks. Password login and account invites are unavailable.

Account invites live in `invites`, separate from box `membership_invitations`. The stored token is a SHA-256 digest. A box owner can invite any role, a coach can invite an athlete, and an athlete cannot invite. Accepting an invite creates a user and a login token. It does not create a box membership.

The web app selects `AuthService` with `VITE_AUTH_MODE`. The OIDC browser client stays in the codebase.

## Consequences

- Local mode fails startup when the HMAC secret is missing or shorter than 32 bytes.
- Login failures use one message. A single API process pauses password checks after repeated failures; that pause is not shared across instances.
- The browser stores the local access token in `sessionStorage`.
- OIDC still requires `CTOSFIT_SECURITY_AUDIENCE`. There is no default audience on that path.
- A later provider is a new adapter pair plus the mode switch, not a change to domain services.
