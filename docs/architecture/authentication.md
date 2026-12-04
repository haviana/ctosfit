# Authentication providers

Ctosfit signs users in through one provider at a time. `CTOSFIT_AUTH_MODE` selects it:

- `local` (the default) checks email and password against the `users` table and issues an HS256 JWT.
- `oidc` keeps the existing resource-server path. The API validates bearer tokens with `CTOSFIT_SECURITY_ISSUER_URI`, `CTOSFIT_SECURITY_JWK_SET_URI`, and `CTOSFIT_SECURITY_AUDIENCE`. Password login and account invites are disabled in this mode.

The web app uses the same choice at build time through `VITE_AUTH_MODE`. `local` shows the email and password form. `oidc` keeps the Authorization Code + PKCE client in `web/src/oidc.ts`.

When API docs are enabled, the generated OpenAPI document describes this as an HTTP bearer JWT scheme named `bearerAuth`. Password login and invite preview are marked as unauthenticated. The document does not include the signing secret.

Business code depends on `AuthenticationProvider`, `TokenIssuer`, `TokenVerifier`, and `CurrentUser`. Those types expose the user id and roles. They do not expose JWT or OIDC types.

## Add a provider

1. Implement `AuthenticationProvider` so `authenticate` returns an `AuthenticatedUser` or fails without saying whether the account exists.
2. Implement `TokenIssuer` and `TokenVerifier` for that provider's tokens. The resource server still needs a `JwtDecoder` bean when the API accepts bearer tokens.
3. Register those beans when `ctosfit.auth.mode` equals the new mode name.
4. Implement `AuthService` in `web/src/auth.ts` and select it from `VITE_AUTH_MODE`.
5. Keep password hashes, raw invite tokens, and signing secrets out of logs.

## Local accounts

`V5__users_and_account_invites.sql` creates `users` and `invites`. Passwords are stored with Spring Security's delegating encoder (BCrypt). The API refuses to start in local mode when `CTOSFIT_AUTH_JWT_SECRET` is missing or shorter than 32 bytes. Tokens use issuer `ctosfit-local`, audience `ctosfit-api`, a `roles` string array, and a 15-minute lifetime (`CTOSFIT_AUTH_TOKEN_TTL_SECONDS`).

There is no open registration. When both `CTOSFIT_BOOTSTRAP_ADMIN_EMAIL` and `CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD` are set and `users` is empty, startup creates one `BOX_OWNER`. Leave both values blank to skip that step; supplying only one is an error. The password must be at least 12 characters. If two processes bootstrap at the same time, the unique email keeps a single owner and the second process continues.

`V7__bootstrap_box_owner` is a Flyway Java migration. When the bootstrap credentials are present during migration in local auth mode, it hashes the password and creates the first `BOX_OWNER` if `users` is empty. With no credentials, V7 records a no-op; the startup bootstrap above can still create the first account when credentials are supplied later. Neither path grants access to an existing box. The owner may create a box, which grants its owner membership.

`CTOSFIT_OIDC_ENABLED` turns on the server-side OAuth redirect client. Leave it false for this browser app. It is separate from `CTOSFIT_AUTH_MODE`: local mode still checks HS256 tokens issued by this API.

After five failed password checks for one email, that process stops checking the password for 30 seconds and still returns `Invalid email or password.` The lock is in memory and does not follow a user across API instances.

The browser keeps the access token in `sessionStorage` for the tab. That survives a refresh and is cleared on sign-out or expiry. A script running in the page can read it, so the API origin and the web origin must not host untrusted content.

## Invites

An authenticated `BOX_OWNER` can invite `BOX_OWNER`, `COACH`, or `ATHLETE`. A `COACH` can invite `ATHLETE` only. An `ATHLETE` cannot invite, and those management routes require a `BOX_OWNER` or `COACH` authority before the use case runs. `POST /api/invites` returns a link and does not send email. A second pending invite for the same email is rejected. The raw token is 32 random bytes. The database stores only its SHA-256 hex digest. A link expires after 7 days, works once, and can be revoked with `DELETE /api/invites/{id}` while it is still pending. The raw token is part of the shared URL, so it can appear in browser history and access logs.

`GET /api/invites/{token}` is public so the accept page can show the email and role. `POST /api/auth/accept-invite` creates the user with the invite's role and returns a login token. Accepting an account invite does not create a box membership. The new user still needs an active membership before tenant-owned routes succeed. Token roles only select the route group, which is unchanged: `/api/box-owner/**`, `/api/coaches/**`, and `/api/athletes/**` still require the matching authority, and tenant checks still require `X-Box-Id` plus an active membership.

`CTOSFIT_WEB_PUBLIC_URL` is the origin used in invite links. When it is blank, the first `CTOSFIT_WEB_ALLOWED_ORIGINS` entry is used.
