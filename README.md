# Ctosfit

> Working name for a workout-programming and athlete-performance platform for CrossFit and functional-fitness boxes. The name is provisional and may be changed later.

Ctosfit is a workout-first SaaS. The initial goal is to help coaches create, structure, schedule and publish workouts, while athletes can view sessions, log typed results and review progress.

The first release is deliberately not a complete gym-management system. Billing, class booking, access control, native apps and wearable integrations are out of scope for the MVP.

## Product documentation

- [Product vision and scope](docs/product/vision-and-scope.md)
- [MVP requirements](docs/product/mvp-requirements.md)
- [Product roadmap](docs/product/roadmap.md)
- [System architecture (as implemented)](docs/architecture/system.md)
- [Architecture review](docs/architecture-review.md)
- [Architecture overview](docs/architecture/overview.md)
- [Initial domain model](docs/architecture/domain-model.md)
- [Discovery and pilot plan](docs/operations/discovery-and-pilot.md)
- [CrossFit market inspection](docs/operations/market-inspection.md)
- [Render development deployment](docs/operations/render-dev.md)
- [Hand-written OpenAPI sketch](docs/api/openapi.yaml)

## Initial technical direction

- Backend: Kotlin + Spring Boot + Gradle Kotlin DSL
- Frontend: React + TypeScript + Vite. The live stylesheet is `web/src/styles.css`. A static visual example that does not call the API is in `design/redesign-prototype/`.
- Database: PostgreSQL
- API: REST. The running OpenAPI document is generated when `CTOSFIT_OPENAPI_ENABLED=true`. `docs/api/openapi.yaml` is a hand-written sketch.
- Authentication: local accounts by default, or OIDC when `CTOSFIT_AUTH_MODE=oidc`. See [authentication](docs/architecture/authentication.md).
- Delivery: Docker-based local development and GitHub Actions

## Backend foundation

The backend starts as a Kotlin + Spring Boot **modular monolith** with Hexagonal Architecture inside each business module.

### Modules

- `identity` — identity and access
- `box` — gym / training facility context
- `exercise` — exercise catalog
- `programming` — workout and training programming
- `results` — recorded workout outcomes
- `performance` — metrics and performance views
- `app` — Spring Boot composition root

### Platform baseline

Java 25 LTS · Kotlin 2.4.21 · Spring Boot 4.2.0 · Gradle 9.7.0 · Gradle Kotlin DSL · JUnit 5

All plugin and library versions are centralized in [gradle/libs.versions.toml](gradle/libs.versions.toml). Module build files use version-catalog aliases; do not hardcode dependency versions in module scripts. See [dependency management](docs/development/dependency-management.md).

### Run locally

Requirements: JDK 25, Gradle Wrapper 9.7.0 and Docker Compose.

```bash
docker compose up -d postgres
./gradlew clean test
./gradlew :app:bootRun
```

Health endpoint: http://localhost:8080/actuator/health

Swagger UI and the generated OpenAPI document are served with the `local` profile, or when `CTOSFIT_OPENAPI_ENABLED=true`. They stay off otherwise, including production.

- Swagger UI: http://localhost:8080/swagger-ui.html
- OpenAPI document: http://localhost:8080/v3/api-docs

Build: `./gradlew build` · Jar: `./gradlew :app:bootJar`

### Web preview

Requirements: Node.js and npm.

```bash
cd web
npm install
npm run dev
```

The web preview includes a public product landing page and a role-based interactive demo
for box owners, coaches and athletes. Demo actions use fictional sample data in the
browser and do not call a live API or access tenant data.

Configure the authenticated OIDC workspace using the [web app setup guide](web/README.md).

### Architecture

Dependencies point inward: inbound adapters call inbound ports; application services orchestrate domain behavior and outbound ports; outbound adapters implement those ports. Domain and application code must not depend on Spring, HTTP, databases or vendor SDKs.

Read [CLAUDE.md](CLAUDE.md) before making backend changes. See [system architecture](docs/architecture/system.md), [Hexagonal Architecture](docs/architecture/hexagonal-architecture.md), [module boundaries](docs/architecture/module-boundaries.md), [development guide](docs/architecture/development-guide.md), [local development](docs/development/local-development.md), [dependency management](docs/development/dependency-management.md), and [ADRs](docs/decisions/).

## Engineering principles

- Modular monolith with explicit hexagonal boundaries.
- Domain logic independent of delivery and persistence frameworks where practical.
- Multi-tenancy enforced server-side and covered by cross-tenant tests.
- Structured workouts and typed results, not free-text-only records.
- Immutable published workout snapshots.
- Coach approval for AI-generated or AI-modified programming.
- Prefer the simplest infrastructure that safely supports validated product needs.
- Prefer interfaces for meaningful ports and contracts; use abstract classes only for proven shared algorithms or invariants. Prefer composition and avoid duplicated business rules.

## Project management

The initial product backlog is tracked in [Jira](https://hugohaviana.atlassian.net/jira/software/projects/WOD/boards/1).

## Reusable engineering standards

This repository consumes a curated, Ctosfit-adapted snapshot of the agents, skills, standards, governance and workflows maintained in [AI Development Umbrella](https://github.com/haviana/ai-development-umbrella). Start with [AGENTS.md](AGENTS.md), browse [agents](agents/README.md), [skills](skills/README.md), [standards](standards/engineering-principles.md) and [governance](governance/approval-workflow.md). See [UPSTREAM.md](UPSTREAM.md) for adoption and update policy.

## Current status

The app now has box onboarding and owner-managed memberships, local or OIDC bearer authentication, tenant-scoped REST and PostgreSQL persistence for exercises, workout drafts/publications and typed results, and a responsive authenticated browser workspace. The public landing page and sample-data demo remain isolated from live tenant data. Cross-tenant denial is verified against PostgreSQL, as described in [tenant isolation](docs/architecture/tenant-isolation.md). Accepting an account invite creates a user and does not create a box membership. Email delivery of invites and a demonstrated backup restore remain before full MVP acceptance.
