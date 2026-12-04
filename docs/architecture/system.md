# System architecture (as implemented)

This is the current shape of the repository. It describes what the code does. Product intent, decision history, and the tenant-isolation test matrix stay in the documents linked below. Where an older document still describes a direction that was not built, this page says so.

Read next:

- [Product vision and scope](../product/vision-and-scope.md) and [MVP requirements](../product/mvp-requirements.md)
- [ADRs](../decisions/0001-modular-monolith.md), especially [0004 tenant context](../decisions/0004-tenant-context-resolution.md), [0005 local authentication](../decisions/0005-local-authentication.md), [0006 board, library, and private training](../decisions/0006-workout-board-library-and-private-training.md), [0007 structured prescriptions](../decisions/0007-structured-editor-prescriptions.md), and [0008 generated OpenAPI](../decisions/0008-openapi-documentation.md)
- [Authentication](authentication.md), [tenant isolation](tenant-isolation.md), [quality and CI](../development/quality-and-ci.md), [Render development deployment](../operations/render-dev.md)
- [Architecture review](../architecture-review.md) for concrete improvements

The original [overview](overview.md), [backend module note](backend-modules.md), and [domain-model proposal](domain-model.md) are kept as direction and early design. They are not a second description of the running system.

## Purpose

Ctosfit is a workout-first application for a CrossFit or functional-fitness box. A coach writes a structured session, publishes an immutable snapshot for a date, and an athlete logs a typed result against that snapshot. The repository is not a gym-management suite: there is no billing, class booking, or wearable integration.

The running product is one Kotlin/Spring Boot API, one React browser app, and one PostgreSQL database. A static HTML example in `design/redesign-prototype/` shows a later visual direction. It does not call the API and it is not the deployed frontend.

## Domain concepts that exist in code

| Concept | What the code does | Where it lives |
| --- | --- | --- |
| Box | A tenant. Creating a box makes the caller its first owner. | `box` domain, `boxes` table, `POST /api/boxes` |
| User | An account with an email, password hash, and a set of account roles. | `identity`, `users` table |
| Membership | An active or inactive role in one box: `BOX_OWNER`, `COACH`, or `ATHLETE`. A person can belong to more than one box. | `identity`, `box_memberships` |
| Account role | The role set stored on the user and copied into the JWT. It is not the membership role of the selected box. | `users.roles`, token `roles` claim |
| Exercise / movement | A box-owned movement. The first library read copies `StandardMovementCatalog` into that box (`seed_key`). Archive keeps the id so old workouts still point at it. | `exercise`, `exercises`, `exercise_equipment` |
| Workout draft | An editable, versioned document of ordered sections. Each edit advances `version`. | `programming`, `workout_drafts.content_json` |
| Section | A `WorkoutBlock`: coach-written title, a format (AMRAP, EMOM, For Time, Tabata, intervals, rounds, sets/reps, chipper, notes, rest), movements, optional time cap and time slot. `BlockIntent` is stored for older documents. | `programming` domain |
| Prescription | RX, Scaled, Beginner, and RX+ variants, with structured targets, set groups, percentage loads, and optional women's fixed loads. Beginner remains distinct from Scaled. | `MovementPrescription`, publication prescription index |
| Day layout | A named outline of sections (name, format, time cap, time slot) with no movements. Creating a draft from a template copies that outline. | `day_layout_templates.sections_json` |
| Audience | `BOX` or `PRIVATE`, plus assigned athlete ids. Private publications are visible to assignees and to owners/coaches. | draft and publication `visibility`, assignment tables |
| Publication | An immutable snapshot of one draft version, scheduled on a date. Later draft edits do not change it. | `workout_publications`, database triggers |
| Result | An append-style row for one athlete, one publication, one metric, one prescription, and one typed score. Another submission inserts another row. | `results`, `workout_results` |
| Personal best | Derived in the results module from that athlete's rows in the selected box. Time-cap and did-not-finish attempts are excluded. | `GetMyPersonalBestsService` |

The [domain-model proposal](domain-model.md) still lists a composite score type, a separate benchmark aggregate, and a performance module that derives personal records. The code has seven score shapes (`LOAD`, `TIME`, `REPS`, `ROUNDS_AND_REPS`, `DISTANCE`, `CALORIES`, `COMPLETION`) and computes personal bests inside `results`. The `performance` Gradle project has no Kotlin sources.

There is no AI programming path in the code. The product rule that a coach must approve AI-generated programming is a constraint for later work, not a current control.

## System context

```mermaid
flowchart LR
  coach[Coach or owner browser]
  athlete[Athlete browser]
  web[web React app]
  api[app Spring Boot API]
  db[(PostgreSQL)]

  coach --> web
  athlete --> web
  web -->|"Bearer JWT and X-Box-Id"| api
  api --> db
```

Local development runs PostgreSQL 17 from `docker-compose.yml`. The API image is built from `Dockerfile` (Temurin 25). The only deployment described in the repo is the Render development blueprint in `render.yaml`: API service, static web service, and PostgreSQL. Object storage, email delivery, and an error-tracking service are not wired up. Exercise rows can store a `media_reference` string; nothing uploads that media.

## Backend modules and layers

Gradle projects, from `settings.gradle.kts`: `app`, `identity`, `box`, `exercise`, `programming`, `results`, `performance`.

`app` is the only Spring Boot application. It depends on every business module. No business module depends on another, and none depends on `app`. Cross-module work is connected in `app` by calling a module's inbound port and adapting the result into the next module's types. `TenantContextConfiguration` is that composition root. `CtosfitApplication` scans `com.ctosfit`, so `@RestController` classes inside `exercise`, `programming`, and `results` are picked up from the classpath.

```mermaid
flowchart TB
  subgraph adapters [Inbound adapters]
    authHttp[app security controllers]
    exerciseHttp[exercise HTTP]
    programmingHttp[programming HTTP]
    resultsHttp[results HTTP]
  end

  subgraph application [Application services and ports]
    identityApp[identity]
    boxApp[box tenant context]
    exerciseApp[exercise]
    programmingApp[programming]
    resultsApp[results]
  end

  subgraph domain [Domain types]
    identityDom[accounts memberships roles]
    boxDom[TenantContext]
    exerciseDom[Exercise catalog]
    programmingDom[drafts publications layouts]
    resultsDom[scores and results]
  end

  subgraph outbound [JDBC adapters]
    appJdbc[app JDBC for accounts invites boxes roster]
    moduleJdbc[module JDBC for memberships exercises workouts results]
  end

  db[(PostgreSQL via Flyway in app)]

  authHttp --> identityApp
  authHttp --> boxApp
  exerciseHttp --> exerciseApp
  programmingHttp --> programmingApp
  resultsHttp --> resultsApp
  identityApp --> identityDom
  boxApp --> boxDom
  exerciseApp --> exerciseDom
  programmingApp --> programmingDom
  resultsApp --> resultsDom
  boxApp --> identityApp
  programmingApp --> exerciseApp
  resultsApp --> programmingApp
  identityApp --> appJdbc
  identityApp --> moduleJdbc
  exerciseApp --> moduleJdbc
  programmingApp --> moduleJdbc
  resultsApp --> moduleJdbc
  appJdbc --> db
  moduleJdbc --> db
```

The arrows from `box` to `identity`, `programming` to `exercise`, and `results` to `programming` are runtime wiring in `app`, not Gradle dependencies. Examples:

- `ActiveMembershipLookup` is implemented by calling identity's `FindActiveMembership`.
- `WorkoutExerciseCatalog` calls exercise's `ManageExercises.search` and rejects a draft whose movement id is not in the selected box.
- `PublishedWorkoutLookup` calls programming's `GetPublishedWorkoutSnapshot` before a result is stored.

`identity` and `box` do not depend on Spring. Their JDBC adapters use `javax.sql.DataSource`. HTTP for auth, boxes, memberships, and both invite flows lives under `app/src/main/kotlin/com/ctosfit/security/`.

`exercise`, `programming`, and `results` put Spring MVC controllers in `adapter/in/http` and JDBC in `adapter/out`. That matches the sample tree in [hexagonal architecture](hexagonal-architecture.md). Those three modules depend on `spring-boot-starter-web`, and their controllers carry OpenAPI annotations. Domain and application packages in those modules do not import Spring. [ADR 0008](../decisions/0008-openapi-documentation.md) allows the annotations on HTTP adapters. `identity` and `box` do not follow that sample tree: their HTTP adapters, and the box JDBC adapter, live in `app`.

`performance` is an empty library. `box` has domain and application code and no `adapter` package; `JdbcBoxOnboardingRepository` and `JdbcBoxRoster` are in `app`.

Each module still duplicates identifiers (`BoxId`, user id) as its own value types. The composition root copies the string from one type to the next.

## Request flow: publish, then log a result

```mermaid
sequenceDiagram
  participant Coach
  participant API as app API
  participant Box as box ResolveTenantContext
  participant Prog as programming PublishWorkout
  participant Ex as exercise catalog
  participant DB as PostgreSQL
  participant Athlete
  participant Res as results SubmitWorkoutResult

  Coach->>API: POST /api/coaches/workouts/{id}/publish
  API->>API: JWT role must be BOX_OWNER or COACH
  API->>Box: X-Box-Id plus authenticated subject
  Box->>DB: active membership in that box
  Box-->>API: TenantContext role owner or coach
  API->>Prog: publish draft id and date
  Prog->>DB: load draft and audience in that box
  Prog->>Ex: every movement id exists in the box
  Prog->>DB: insert snapshot, assignments, metrics, prescriptions in one transaction
  Note over DB: UPDATE and DELETE on the snapshot tables raise an exception

  Athlete->>API: POST /api/athletes/results
  API->>API: JWT role must be ATHLETE
  API->>Box: X-Box-Id plus subject
  Box-->>API: TenantContext role athlete
  API->>Res: publication, metric, prescription, score
  Res->>Prog: GetPublishedWorkoutSnapshot for this viewer
  Prog->>DB: publication in this box, private rows filtered
  Res->>DB: insert one typed workout_results row
```

Publication checks live in `WorkoutDraft.publish`: at least one section, and each section has movements, instructions, notes, or rest. `JdbcWorkoutRepositories.save` for a publication turns autocommit off and commits the snapshot, assignment rows, metric index, and prescription index together. A foreign-key failure becomes "exercise unavailable in this box".

The athlete does not send a box id or an athlete id in the body. `SubmitWorkoutResultService` takes both from `CurrentAthleteContextProvider`. The publication lookup returns nothing when the caller cannot see a private snapshot, so the result is rejected as not found. Personal bests are a read model over the caller's own rows, not a stored table and not the `performance` module.

Draft replacement that also sets an audience uses a Spring `TransactionTemplate` (`workoutDraftTransaction`). A single-field draft save does its own `INSERT ... ON CONFLICT` and refuses the write when a newer `version` is already stored.

## Multi-tenancy and authorization

One PostgreSQL database, shared schema. Tenant-owned rows carry `box_id`. There is no row-level security.

Two different role checks run on the way in. Both are required, and they are not the same fact:

1. Spring Security reads the JWT `roles` claim and allows a route group. Unknown role names are ignored. The matcher is in `SecurityConfiguration`. `POST /api/auth/login`, `POST /api/auth/accept-invite`, and `GET /api/invites/{token}` are public. `GET /api/invites` (the list, without a token path) requires `BOX_OWNER` or `COACH` and is declared before the public preview matcher. `POST /api/boxes` needs any authenticated user. Membership collection routes are authenticated and then checked again for an owner membership. Other `/api/box-owner/**` routes need a `BOX_OWNER` claim. `/api/coaches/**` needs `BOX_OWNER` or `COACH`. `/api/athletes/**` needs `ATHLETE`. Every other `/api/**` path is denied.
2. Tenant-owned use cases read `X-Box-Id`. `RequestTenantContextResolver` requires a UUID and calls `ResolveTenantContext`, which loads the caller's membership and keeps it only when the status is `ACTIVE`. The use case then requires the membership role for that operation. A missing or non-UUID header is 400. No active membership is 403. A resource id that is not in the selected box is 404, including when the same caller can open that id in another box.

The client box id is a selector. It is not authorization until the membership lookup succeeds. Repository queries bind that resolved box id. The denial matrix and the PostgreSQL suites are in [tenant isolation](tenant-isolation.md).

Account roles and membership roles can diverge. Local login copies `users.roles` into the token. Accepting an account invite stores the invited role on the user and does not insert a membership ([ADR 0005](../decisions/0005-local-authentication.md)). An owner can later attach that user id to a box with a different role. The browser workspace also has a role dropdown that only chooses which API group to call. It does not change the token.

Private-workout visibility uses the token, not the membership role. `currentWorkoutViewer` sets `seesAllPrivate` when the JWT authorities include `BOX_OWNER` or `COACH`. Schedule and publication reads then filter with `WorkoutPublication.isVisibleTo`. A token that is only `ATHLETE` does not see another athlete's private session. A token that also carries `COACH` or `BOX_OWNER` does, even if the membership in the selected box is `ATHLETE`. Local invites currently store one account role, so that combination is not created by the invite flow. OIDC can supply any `roles` claim the issuer puts on the token.

Account invites (`/api/invites`) are authorized from the account role on the token. They are not scoped by `X-Box-Id`. A second, older membership-invitation API (`POST /api/box-owner/invitations`, `POST /api/invitations/accept`) is box-scoped, owner-only, and its delivery adapter logs the address instead of sending mail.

## Persistence

Flyway migrations live only in `app/src/main/resources/db/migration` (`V1` through `V6`). Business modules do not ship their own schema. The product database is PostgreSQL. The Spring context smoke test uses H2 with Flyway disabled (`application-test.yml`). Tenant-isolation and local-auth tests use Testcontainers `postgres:17`, the same major version as `docker-compose.yml`. `render.yaml` asks for PostgreSQL 16.

| Storage | Shape |
| --- | --- |
| Boxes, memberships, users, invites, exercises, equipment | Relational columns and check constraints |
| Workout drafts and publications | Relational identity, schedule, version, and visibility, plus `content_json` JSONB |
| Day layouts | `sections_json` JSONB |
| Publication metrics and prescriptions | Relational indexes used by result foreign keys |
| Results | One column set per score type, with a check that exactly one shape is populated |
| Private audience | `workout_draft_assignments` and `workout_assignments` |

`WorkoutDocument.schemaVersion` is written as `1`. The loader rejects any other value. New prescription fields are optional on that same version, which matches [ADR 0006](../decisions/0006-workout-board-library-and-private-training.md). The integer `version` column is the draft's optimistic concurrency token and the publication's snapshot version, not a JSON schema version. [ADR 0007](../decisions/0007-structured-editor-prescriptions.md) notes that an older binary may fail to decode `RX_PLUS` or `REST`.

`workout_publications`, `publication_metrics`, and `publication_prescriptions` have `BEFORE UPDATE OR DELETE` triggers that raise `published workout snapshots are immutable`. `workout_assignments` is not in that trigger list. Its foreign key is `ON DELETE CASCADE`, which cannot run while the publication delete trigger aborts the statement. An update or delete of an assignment row itself is not rejected by the database.

Results have no update or delete method on `WorkoutResultRepository`. The table has no immutability trigger, so a direct SQL session can change a score.

`PostgresDataSourceEnvironmentPostProcessor` accepts either discrete `CTOSFIT_DATABASE_*` variables or a `postgresql://` URL, and it does not log the URL or the password. Local defaults in `application.yml` and `docker-compose.yml` are the development user `ctosfit`. The `local` profile sets a development-only JWT secret in `application-local.properties`.

## API surface

The API is stateless JSON under `/api`. CSRF is disabled for that matcher. CORS allows the configured web origins and the headers `Authorization`, `Content-Type`, and `X-Box-Id`.

| Area | Routes | Notes |
| --- | --- | --- |
| Session | `POST /api/auth/login`, `POST /api/auth/accept-invite`, `GET /api/auth/me` | Local mode issues an HS256 JWT, issuer `ctosfit-local`, audience `ctosfit-api`, 15-minute default lifetime |
| Account invites | `POST/GET /api/invites`, `DELETE /api/invites/{id}`, `GET /api/invites/{token}` | Link is returned to the caller. The database stores a SHA-256 digest. Accepting creates a user, not a membership |
| Boxes and memberships | `POST /api/boxes`, `/api/box-owner/memberships` | Owner cannot drop the last owner. Membership changes are serialized per box in the JDBC adapter |
| Membership invitations | `POST /api/box-owner/invitations`, `POST /api/invitations/accept` | Separate from account invites. Delivery logs; it does not send email |
| Exercises | `/api/coaches/exercises`, `GET /api/athletes/exercises` | Athletes can search. They cannot create, update, or archive |
| Drafts and publication | `/api/coaches/workouts`, block routes, `/publish`, `/audience`, `GET /api/coaches/schedule` | Publish takes a date. Setting a date does not publish by itself |
| Day layouts and roster | `/api/coaches/day-layouts`, `GET /api/coaches/members` | Members lists active athletes in the selected box |
| Athlete sessions | `GET /api/athletes/workouts?date=`, `GET /api/athletes/publications/{id}` | Private sessions are filtered for the viewer |
| Results | `POST/GET /api/athletes/results`, `GET /api/athletes/personal-bests`, `GET /api/coaches/results` | Coach results are every result in the selected box |

When `ctosfit.openapi.enabled` is true, springdoc serves `/v3/api-docs`, `/v3/api-docs.yaml`, and Swagger UI. The property defaults to false, the `local` profile turns it on, and the Render blueprint sets `CTOSFIT_OPENAPI_ENABLED=false`. Security permits those paths only while the flag is on ([ADR 0008](../decisions/0008-openapi-documentation.md)).

`docs/api/openapi.yaml` is still a hand-written sketch. Its header says it is not generated from the controllers. It does not list auth, account invites, day layouts, audience, athlete exercise search, draft list/replace, or coach members. The generated document is the one that follows the controllers. `OpenApiDocumentationTest` checks the bearer scheme and a handful of operations, not every route.

Error handling is local to each controller advice. Handled cases return `{ "error": "<message>" }` with 400, 403, 404, or 409. There is no shared problem-details type. Unhandled exceptions use Spring Boot's default error response.

## Web frontend

`web/` is a Vite + React 19 + TypeScript app. Routing is a pathname function in `web/src/routes.ts`: `/`, `/coach`, `/athlete`, `/invite/:token`, and a not-found state. There is no React Router. Styling is `web/src/styles.css`. `web/package.json` does not depend on Tailwind CSS or shadcn/ui. The [overview](overview.md) still names those libraries. The root README points at `styles.css` and at the static prototype.

`web/src/auth.ts` selects an `AuthService` from `VITE_AUTH_MODE`. `local` posts to `/api/auth/login` and keeps the access token in `sessionStorage` for the tab. `oidc` uses Authorization Code + PKCE in `web/src/oidc.ts`. The token is readable by any script on the origin. The API origin and the web origin are separate in the Render blueprint.

`AuthenticatedWorkspace` is the live client: box id (stored as `ctosfit.selectedBox`), role dropdown, exercise library, draft editor, publish, athlete schedule, typed results, personal bests, membership edits, and account invites. `App.tsx` also contains the public landing page and a demo that keeps fictional sample data in the browser and does not call the API. `api-client.ts` sends `Authorization` and, when a box is selected, `X-Box-Id`.

The Quality workflow runs `npm test` (Vitest) and `npm run build` (`tsc --noEmit` and Vite). `package.json` has no `lint` script, so the workflow's `npm run --if-present lint` does nothing.

## Build, test, CI, and deployment

Baseline recorded in [ADR 0003](../decisions/0003-java25-spring-boot-42.md) and `gradle/libs.versions.toml`: Java 25, Kotlin 2.4.21, Spring Boot 4.2.0, Gradle 9.7.0. Versions are catalog aliases. Spring Boot's BOM is imported in modules that use Spring libraries.

Useful commands, also listed in the root README:

```bash
docker compose up -d postgres
./gradlew clean test
./gradlew build
./gradlew :app:bootRun
./gradlew :app:bootJar
./gradlew :app:test -PincludeTags=tenant-isolation
```

`includeTags` that matches nothing fails `:app:test`.

Tests that exist:

- Domain and application tests with in-memory port fakes in `identity`, `box`, `exercise`, `programming`, and `results`. No Spring.
- Controller tests with fake ports for exercises, workouts, and results.
- `CtosfitApplicationTest` loads the Spring context on H2 with Flyway off.
- `PostgreSqlTenantIsolationTest` and `ExerciseTenantIsolationIntegrationTest` use Testcontainers PostgreSQL 17 and the Flyway schema. They are not disabled when Docker is missing. Both are tagged `tenant-isolation`.
- `LocalAuthIntegrationTest` covers password login and account invites against PostgreSQL.
- Security filter tests and an OpenAPI smoke test.
- Vitest covers routes, auth, the API client, and parts of the editor.

The tenant-isolation gate is `scripts/require-tenant-isolation-results.sh`. It requires the JUnit XML to show 31 tests in `PostgreSqlTenantIsolationTest` and 7 in `ExerciseTenantIsolationIntegrationTest`, with no failures, errors, or skips. [quality and CI](../development/quality-and-ci.md) and [tenant isolation](tenant-isolation.md) cite the same counts. The script is the check that CI runs.

GitHub Actions workflows:

| Workflow | When | What it does |
| --- | --- | --- |
| CI (`.github/workflows/ci.yml`) | Pull requests and pushes to `main` | JDK 25, `docker info`, `./gradlew clean test build`, then the tenant-isolation script. `contents: read`. |
| Quality (`.github/workflows/quality.yml`) | Pull requests, pushes, and manual runs | Conflict-marker and whitespace check, `bash -n` on shell scripts, `scripts/render-deploy.test.sh`, then the same Gradle `check` plus the tenant-isolation script, then the web `npm ci`, test, and build on Node 22. |
| Security Scan (`.github/workflows/security-scan.yml`) | Pull requests, pushes, and manual runs | Trivy filesystem scan for vulnerabilities, misconfiguration, and secrets at HIGH and CRITICAL. The action is pinned to a commit. A failing scan fails the job and uploads a SARIF artifact. |
| AI Code Review (`.github/workflows/ai-code-review.yml`) | `pull_request_target` and manual runs | Advisory. It reads the diff through the GitHub API and does not check out pull-request code. It skips with a notice when `OPENAI_API_KEY` is unset. It is not a merge gate. |
| Deploy (`.github/workflows/deploy.yml`) | After CI and Quality succeed on a push to `main`, or a manual run from `main` | Calls `scripts/render-deploy.sh` for that commit. It deploys only while the commit is still the tip of `main`, and only after both workflows succeeded for that SHA. The API deploy is watched before the web deploy starts. |
| Jira workflow | Pull-request events | Separate status sync. It is not one of the build checks. |

CI and Quality both run the full Gradle test suite, including the Testcontainers suites.

Deployment, as far as the repo shows, is the development environment in [render-dev](../operations/render-dev.md) and `render.yaml`:

- `ctosfit-api-dev`, Docker, Frankfurt, health check `/actuator/health/readiness`, `autoDeployTrigger: off`
- `ctosfit-web-dev`, static site from `web/`, history rewrite to `index.html`, `VITE_AUTH_MODE=local`, `VITE_API_URL` pointing at the API host
- `ctosfit-db-dev`, PostgreSQL 16
- Local auth mode, generated JWT secret, bootstrap admin left for the dashboard (`sync: false`)
- GitHub Actions is the automatic deploy path. Rollback is a redeploy of an earlier Render release.

There is no second environment file for staging or production. [Backup and restore](../operations/backup-and-restore.md) describes `scripts/backup-restore.sh` into an empty database. The root README still treats a demonstrated restore as unfinished MVP work.

## Cross-cutting behavior

**Auth and bootstrap.** `CTOSFIT_AUTH_MODE` selects `local` (default) or `oidc`. Local mode refuses to start when `CTOSFIT_AUTH_JWT_SECRET` is missing or shorter than 32 bytes. Passwords use Spring Security's delegating BCrypt encoder. After five failures for one email, that process stops checking the password for 30 seconds and still returns the same error. The lock is in memory. If both bootstrap email and password are set and `users` is empty, startup inserts one `BOX_OWNER`. Either value alone fails startup. A concurrent second insert hits the unique email and continues. OIDC mode validates issuer, JWK set, and audience, and it disables password login and account invites. `CTOSFIT_OIDC_ENABLED` is a separate server-side OAuth client switch and is false for this browser app. Details and the provider extension steps are in [authentication](authentication.md).

**Config.** Environment variables override `application.yml`. The `local` profile adds the Compose database URL and a development JWT secret. Web build-time variables are `VITE_API_URL`, `VITE_AUTH_MODE`, and the OIDC issuer, client id, and redirect URI.

**Observability.** Actuator exposes `health` and `info`, with probes enabled, so readiness is `/actuator/health/readiness`. The container health check and the Render health check use that path. The process listens on `PORT` (default 10000 in the image, 8080 from the local profile). Graceful shutdown is on. There is no metrics export, tracing, or error tracker in the dependencies. The overview's OpenTelemetry and Sentry lines are a direction, not an implementation. The one application log found for this path is membership-invitation delivery, which logs the invite email.

**Errors.** Domain code throws `IllegalArgumentException`, `IllegalStateException`, or a small set of module exceptions. Each HTTP adapter maps those to status codes. Login failures use one message and do not reveal whether the email exists.

## Where older docs disagree with the code

| Document | What it says | What the code does |
| --- | --- | --- |
| [overview](overview.md) | Versions will be chosen later. Frontend is Tailwind and shadcn/ui. Media is S3. Observability is OpenTelemetry, and Sentry is under evaluation. Notifications is a module. | Versions are fixed in ADR 0003. The web app is Vite, React, and `styles.css`. There is no object storage, no OpenTelemetry, and no notifications module. |
| [backend-modules](backend-modules.md) ownership table | `performance` owns derived personal records. | That Gradle project has no sources. Personal bests are computed in `results`. The dependency section of that page now matches the Spring Web adapters. |
| [domain-model](domain-model.md) | Proposal, including composite scores and a performance module for personal records. Several product questions are listed as open. | Personal bests are in `results`. There is no composite score. Publications are not shared across boxes. An athlete can store more than one result for the same publication, because `workout_results` has no uniqueness constraint on that combination. Exercises are copied per box. |
| `render.yaml` versus Compose and Testcontainers | PostgreSQL 16 on Render. | Local and CI use PostgreSQL 17. |
| [hexagonal architecture](hexagonal-architecture.md) sample tree | Each business module contains `adapter/in` and `adapter/out`. | `exercise`, `programming`, and `results` do. `identity` and `box` keep HTTP, and box persistence, in `app`. Domain and application packages do not import Spring, which is the constraint that guide states. |
