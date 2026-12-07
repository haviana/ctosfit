# Ctosfit web app

The web app contains a public landing page, a fictional browser-only demo, and a separate authenticated workspace connected to the REST API.

The application routes are:

- `/` — public landing page, demo, and signed-in box onboarding.
- `/sign-in` — invite-only local or OIDC sign-in.
- `/coach` — responsive coach workspace shell.
- `/athlete` — responsive athlete workspace shell.
- `/invite/:token` — accept an account invite.

## Local sign-in

`VITE_AUTH_MODE=local` is the default. The sign-in form calls `POST /api/auth/login` and stores the access token in `sessionStorage` for the tab. That keeps the session across a refresh. Any script on the page can read it, so do not load untrusted content on this origin. Sign-out and expiry clear the token. Owners and coaches can create an invite link from the workspace and copy it. There is no open registration and the app does not send invite email.

Set `VITE_AUTH_MODE=oidc` to use the provider flow below instead. Both implementations live behind `createAuthService()` in `web/src/auth.ts`.

Routes select the user experience only. They do not grant permissions: the API
continues to enforce active membership, role, and box scope on every request.

## Configure OIDC sign-in

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_OIDC_ISSUER_URL` to the OIDC issuer URL, `VITE_OIDC_CLIENT_ID` to a public browser client, `VITE_OIDC_REDIRECT_URI` to the exact registered callback URL, and `VITE_API_URL` to the Ctosfit API origin.
3. Configure the OIDC client for Authorization Code + PKCE (`S256`) and allow the local redirect URI. The issuer must expose its standard `.well-known/openid-configuration` document and permit browser CORS for discovery and token exchange.
4. Set backend `CTOSFIT_AUTH_MODE=oidc`, `CTOSFIT_SECURITY_ISSUER_URI`, `CTOSFIT_SECURITY_JWK_SET_URI`, and `CTOSFIT_SECURITY_AUDIENCE` to the matching issuer, signing keys, and API audience. The audience has to be set; the API does not assume `ctosfit-api` for OIDC tokens. Configure the API CORS policy to allow the web origin.
5. Run `npm run dev` and select **Sign in**. After authentication, provide the UUID of a box where the signed-in subject has active membership.

The browser flow uses OIDC state, nonce, and PKCE. The bearer token is stored only in `sessionStorage` for that tab, is never logged, and is removed on sign-out or expiry. The box ID is a selection hint; every request also requires server-side membership and role checks. Do not put a client secret in this app. The identity provider and API must use HTTPS outside local development.

## Live workspace

Choose Coach to create an exercise, create a structured workout draft, and publish a dated immutable snapshot. Choose Athlete to view the selected date's published workouts, submit a typed result linked to its publication, and review history and comparable personal bests. Actions call the authenticated API and do not write to the fictional demo.

In the coach workspace, **Week** shows a Monday–Sunday programming calendar distinguishing **Published** snapshots from planned **Draft** workouts (plus any **Unscheduled drafts** without a planned date), and opening a day or session jumps directly into the studio with workspace state preserved. Add movements in **Library** or from the programming library panel. In **Program**, set an optional **Planned date** (or save unscheduled), create a section, drag a library movement into it, or select a section and use **Add**. Choose **Sets x Reps** to enter sets and reps on the section. The section reps apply to each movement's RX prescription; Scaled and RX+ remain editable below. Each movement shows RX, Scaled, legacy Beginner when stored, and RX+ on the board. **Save draft** writes the current layout and planned date; publishing the last saved version stays in the drafts list and defaults its publish date to the draft's planned date when set.

The editor's visual direction is recorded in the [Training Ledger canvas study](../docs/design/training-ledger.png) and its [design philosophy](../docs/design/training-ledger.md).

The landing page walkthrough at **Explore the demo** remains isolated from the API and uses sample Northline data only. The signed-out `/coach` **Week** tab shows a sample demo calendar and the `/coach` board can save a browser-local demo workout and show it on **Today**; neither writes to a box or calls `/api/`. Sign in from **Account** to create a separate authenticated workout draft in the box editor. Demo movements are fictional and are not imported into a box.

## Structured workout editor (WOD-20)

Coaches can reopen saved server drafts, edit ordered sections and movements, and save before explicitly publishing a snapshot. Setting a date does not publish a draft. The library lets coaches create missing movements. Save a named benchmark workout as a draft, then insert an independent copy through the editor benchmark selector. Day layouts remain reusable outlines.

Prescriptions support Scaled, RX and RX+, grouped sets, explicit targets and loads, variant movement choices and timing, and unscored rest/notes. Percentage loads display the prescribed percentage of the matching movement's 1RM; athlete-specific calculations are deferred to WOD-67. Existing Beginner data is preserved.

For common WODs, choose a **Workout pattern** on the section and add movements in order. **For Time** accepts a shared rep ladder such as `21-15-9`; enter Thruster's RX loads as `43` kg for men and `23` kg for women, then add Pull-Up. **EMOM** asks for interval length and count; add Toes-to-Bar (`3` reps), Power Clean (`2` reps, `100/80` kg), and Double-Under (`50` reps). Every listed movement repeats each interval. **Find 1RM** accepts a Back Squat movement and records the athlete's heaviest load. **AMRAP** asks for a duration and optional rest between rounds; add Double-Under (`100` reps), Bar Muscle-Up (`10` reps), and Handstand Walk (`100` meters), then set round rest to `60` seconds. The WOD preview updates as the section is edited. EMOM interval count and AMRAP duration are required before saving.
