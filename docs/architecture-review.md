# Architecture review

A short list of improvements that follow from the code as described in [system architecture](architecture/system.md). Each item is something a later change can pick up on its own. Effort is S (one focused change), M (several modules or a migration plus tests), or L (a product-wide redesign).

The tenant-isolation suites, publication triggers, typed score check constraint, and the default-off OpenAPI flag are in good shape. They are not repeated here as work to do.

## High

### 1. Account roles and box membership are two authorization systems

**Problem.** The JWT `roles` claim selects the route group in `app/src/main/kotlin/com/ctosfit/security/SecurityConfiguration.kt`. The selected box is authorized again from `box_memberships` in `RequestTenantContextResolver` and `ResolveTenantContextService`. Those roles are stored separately: `users.roles` is an account-wide string, and membership is per box. Accepting an account invite writes the user and does not insert a membership (`AcceptAccountInviteService`, [ADR 0005](decisions/0005-local-authentication.md)).

Private sessions use a third check. `TenantContextConfiguration.currentWorkoutViewer` sets `seesAllPrivate` from the token authorities, and `GetScheduledWorkoutSnapshotsService` filters with that flag. A token that carries `COACH` or `BOX_OWNER` can see every private publication in a box where the caller's membership is only `ATHLETE`, if the token also has `ATHLETE` so the athlete route is allowed. Local invites store one role, so the invite flow does not create that token today. An OIDC `roles` claim can.

The web client makes this easier to misuse. `web/src/AuthenticatedWorkspace.tsx` lets the signed-in person pick `BOX_OWNER`, `COACH`, or `ATHLETE` in the page. That choice only selects which routes to call.

Account invites (`ManageAccountInvitesService`) authorize from the account role and are not limited to a box. A coach token can create an athlete account with no active membership anywhere.

**Why it matters.** Tenant isolation for drafts, publications, and results is tested and holds when the membership check runs. Private-training visibility and "who may invite" do not use that same check. A person who is a coach in one box and an athlete in another cannot be represented by one token without either blocking athlete routes or widening private visibility.

**Direction.** Make the membership role of `X-Box-Id` the only role that authorizes tenant routes and private visibility. Keep the token as proof of who the user is. Issue or accept multiple account roles only when each box still re-checks membership. Fold account invites into the box that created them, and create the membership when the invite is accepted, or keep the two steps and stop offering a role dropdown the token cannot honor.

**Effort.** M.

### 2. Publication audience rows are outside the immutability trigger

**Problem.** `app/src/main/resources/db/migration/V2__workouts_and_publications.sql` blocks `UPDATE` and `DELETE` on `workout_publications`, `publication_metrics`, and `publication_prescriptions`. `V6__movement_library_layouts_and_private_training.sql` adds `workout_assignments` with `ON DELETE CASCADE` and no trigger. [ADR 0006](decisions/0006-workout-board-library-and-private-training.md) says a private publication cannot be reassigned after publish. The application does not expose that update. The database does not reject it. The cascade also cannot succeed, because deleting the publication hits the trigger first.

`workout_results` is append-only in `JdbcWorkoutResultRepository` and has no matching trigger. A SQL session can change a stored score.

**Why it matters.** The snapshot invariant is enforced in the database for the document and not for the audience that decides who may read it or log against it. A restored backup or a one-off query can change who a private workout belongs to without a new publication version.

**Direction.** Add the same reject-mutation trigger to `workout_assignments`, and drop `ON DELETE CASCADE` or replace it with a rule that matches the publication trigger. Decide whether results are immutable and, if they are, enforce that in the table. Cover both with a PostgreSQL test that attempts the update.

**Effort.** S.

### 3. CI and Render do not use the same PostgreSQL major version

**Problem.** `docker-compose.yml` and `PostgreSqlTenantIsolationTest` use `postgres:17`. `render.yaml` sets `postgresMajorVersion: "16"` for `ctosfit-db-dev`. Flyway is the only schema path, and it runs on whichever server the process connects to.

**Why it matters.** A migration or a JSONB expression that passes Testcontainers can still fail on the development database, or the reverse. The tenant-isolation gate cannot see that difference.

**Direction.** Pin one major version in Compose, Testcontainers, and the blueprint. Apply the next migration to a disposable database of that version before relying on the Render deploy. Record the choice next to [ADR 0003](decisions/0003-java25-spring-boot-42.md).

**Effort.** S, unless the live Render database has to be upgraded, which is an operational change outside this repo.

## Medium

### 4. The hand-written OpenAPI file is still treated as the contract

**Problem.** [ADR 0008](decisions/0008-openapi-documentation.md) adds a generated document at `/v3/api-docs` when `CTOSFIT_OPENAPI_ENABLED=true`. `docs/api/openapi.yaml` remains a separate sketch. It has no auth, account-invite, day-layout, audience, athlete-exercise, draft list/replace, or coach-member paths. `OpenApiDocumentationTest` asserts a few operations and the bearer scheme, not the full route list.

**Why it matters.** Two documents will drift, and the one linked from the README is the stale one. Clients and reviewers can miss routes that exist only on the controllers.

**Direction.** Point readers at the generated document. Either commit a generated artifact in CI and fail when it differs, or delete the paths from the hand-written file and leave a pointer. Extend the smoke test so a removed controller mapping fails the build.

**Effort.** S.

### 5. Two invite implementations, and neither finishes onboarding

**Problem.** Account invites live in `invites` and `ManageAccountInvitesService`. Membership invitations live in `membership_invitations` and `InviteMembershipService`. The web app uses the first (`web/src/InviteManager.tsx`). The second is still mounted (`MembershipInvitationController`). Its delivery bean in `TenantContextConfiguration` logs `email`, `role`, and `expiresAt` and does not send mail. The log line is the only application log on this path, and it contains a personal address.

**Why it matters.** Owners can create a user who still cannot open a box, and a second API can create a box invitation the product UI does not use. The log stores invitee addresses in whatever log drain the process has.

**Direction.** Keep one invite use case that creates the account and the membership, or that clearly sequences those two steps. Remove or hide the unused HTTP route. Stop logging the email address. Send mail only when a real provider is configured.

**Effort.** M.

### 6. Spring and persistence are not where the module rules say they are

**Problem.** `exercise`, `programming`, and `results` depend on Spring Web and host their controllers. `exercise/build.gradle.kts`, `programming/build.gradle.kts`, and `results/build.gradle.kts` each declare `dependencies` twice, and the blocks are not identical. Flyway SQL lives only under `app`. `TenantContextConfiguration` is the single wiring class for every use case, and it maps duplicated id types by copying strings. `performance` has a README and a Gradle build and no sources, while personal bests are implemented in `results`. The ownership table in [backend-modules](architecture/backend-modules.md) still assigns those personal records to `performance`.

There is no ArchUnit or similar test that fails when a domain package imports Spring or when one business module imports another.

**Why it matters.** The boundary is real for Gradle dependencies between business modules, and domain types are still framework-free. It is not real for "a module owns its adapters and schema." The empty performance project and the double dependency blocks make the build look more modular than it is. A new controller inside a domain module is the path of least resistance, which is how the Spring dependency arrived.

**Direction.** Leave the modular monolith in place ([ADR 0001](decisions/0001-modular-monolith.md)). Move HTTP adapters for exercise, programming, and results next to the other controllers in `app`, or record an ADR that those adapters stay in the module. Put new SQL next to the module that owns the table, or state that `app` owns the schema. Delete the duplicate `dependencies` blocks. Drop `performance` until it has a use case, or move personal bests there with an ADR. Add a small architecture test for "domain does not import Spring" and "business modules do not depend on each other."

**Effort.** M for the moves and the architecture test. S for the Gradle cleanup and the empty module.

### 7. Operability stops at the health check

**Problem.** `application.yml` exposes Actuator `health` and `info` only. Readiness is what Render and the Docker health check call, and that part is in place. There is no tracing, no metrics scrape, no request id, and no error reporter. The overview still lists OpenTelemetry and Sentry as if they were part of the stack. Login throttling in `ThrottledAuthenticationProvider` is per process. Backup steps exist in `docs/operations/backup-and-restore.md` and `scripts/backup-restore.sh`; the README still calls a demonstrated restore unfinished.

**Why it matters.** A failed publish or a cross-instance login attack is visible only as an HTTP status. The development service is a single free-tier instance today, so the in-memory lock matches that deployment and will not match a second instance.

**Direction.** Add a request id and structured logs that omit emails, tokens, and passwords. Expose only the health endpoints already used until there is a collector. Run the documented restore against an empty database once and record the result. Treat a second API instance as a reason to move the login lock to the database.

**Effort.** S for logs and the restore note. M for shared throttling.

### 8. The frontend does not match its own entry points, and the live workspace is one component

**Problem.** `docs/architecture/overview.md` still lists Tailwind CSS and shadcn/ui. `web/package.json` does not. The live UI is `web/src/styles.css` plus large components: `App.tsx` holds the marketing page and the demo, and `AuthenticatedWorkspace.tsx` holds sign-in, box selection, programming, results, and membership. Routing is a hand-written pathname match. The box id is a text field the person pastes. `design/redesign-prototype/` is a separate static example and says so in its README. Quality runs `npm run --if-present lint`, and there is no lint script. There is no browser end-to-end test of publish-then-log.

**Why it matters.** A new contributor will install the wrong UI stack or treat the prototype as the app. The workspace component is where a role or tenant bug lands, and Vitest covers pieces of it rather than the path the tenant-isolation test already proves on the server.

**Direction.** Remove the Tailwind and shadcn/ui line from the overview, or mark it as unused. Split the live workspace by route when the next UI change touches it. Add the lint script Quality already calls, or stop calling it. One browser test that signs in, publishes, and logs a result would lock the contract the API suites already cover.

**Effort.** S for the docs and the lint script. M for the split and a browser test.

## Low

### 9. Error responses are per-controller maps

Each `RestControllerAdvice` builds `mapOf("error" to message)` and forwards `IllegalArgumentException` text. There is no shared problem type. Clients in `web/src/api-client.ts` already accept either a string or an `{ code, message }` object. A single mapper would stop new endpoints from inventing a third shape, and it would let the API hide messages that are only useful in logs.

**Effort.** S.

### 10. CI repeats the same Gradle run and pins actions unevenly

CI runs `./gradlew clean test build`. Quality then runs `./gradlew check`, which executes the tests again, including both Testcontainers suites. That is reliable and slow. `actions/checkout`, `actions/setup-java`, and `gradle/actions/setup-gradle` use floating major tags in CI and Quality. Deploy pins checkout to a commit, and Trivy is pinned to a commit. Pinning the rest to commits matches the DevOps note in `agents/devops-engineer.md` and does not change behavior.

**Effort.** S.

## Suggested order

Do item 2 and item 3 first. They are small, they protect data the product already promises, and they do not need a new user flow. Then item 1, because it is the authorization model every later feature will copy. Items 4 and 5 remove duplicate contracts and duplicate invites before more routes are added. The rest can wait for the change that touches that area.
