# WOD-84 Focused sign-in screen

Move local and OIDC sign-in into one standalone React route at `/sign-in`.
Link to it from the landing page and signed-out Account view. Keep role demos,
signed-in onboarding, password login and invite acceptance on existing paths.

Use existing providers, show invite-only copy, and expose restoration,
submission and failure states. After success, return to the originating coach or athlete workspace,
or the signed-in home workspace for landing-page sign-in. OIDC callbacks use
allowlisted same-origin `/sign-in` variants for this entry point.
The existing return paths and token validation retain their semantics.

Verification covers route and return-path allowlists, form labels and native
constraints, credential failure and retry, OIDC restore, the production build,
and existing repository gates. As this changes the authentication entry point,
require independent security review and human approval before merge.
