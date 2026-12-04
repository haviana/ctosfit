# Local development

## Requirements
- JDK 25
- Gradle 9.7.0
- Docker Compose

Gradle 9.1.0 or later is required to run Gradle on Java 25. Gradle 9.7.0 is selected to stay within the fully supported range documented for Kotlin Gradle Plugin 2.4.21.

The repository includes the Gradle Wrapper, pinned to Gradle 9.7.0. No system Gradle installation is needed.

## Commands
```bash
docker compose up -d postgres
./gradlew clean test
./gradlew build
SPRING_PROFILES_ACTIVE=local ./gradlew :app:bootRun
./gradlew :app:bootJar
```

The `local` profile loads `app/src/main/resources/application-local.properties` and uses the PostgreSQL instance from `docker-compose.yml`.

The app connects to the local PostgreSQL instance and applies versioned Flyway migrations on startup. The local profile uses the URL and credentials in `application-local.properties`. Outside that profile, `CTOSFIT_DATABASE_URL` may be `jdbc:postgresql://host:port/database` or a `postgresql://user:password@host:port/database` connection string. Credentials embedded in the connection string are used only when `CTOSFIT_DATABASE_USERNAME` and `CTOSFIT_DATABASE_PASSWORD` are unset and `spring.datasource.url` is taken from `CTOSFIT_DATABASE_URL`. Set `CTOSFIT_WEB_ALLOWED_ORIGINS` as needed. Origins are comma-separated; the default allows Vite at
`http://localhost:5173`. The credentials in `docker-compose.yml` are for local development only.

Local sign-in is the default. The `local` profile sets a development-only `CTOSFIT_AUTH_JWT_SECRET` in `application-local.properties`. Do not reuse that value anywhere else. To create the first box owner, set `CTOSFIT_BOOTSTRAP_ADMIN_EMAIL` and `CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters) before the first boot of an empty database. Further accounts come from invites. See [authentication](../architecture/authentication.md).

Flyway V7 creates the first `BOX_OWNER` during migration when both bootstrap variables are set. If V7 ran earlier without credentials, the existing startup bootstrap creates the account when they are supplied later. A `BOX_OWNER` still needs an active box membership for tenant-owned routes; creating a box grants that membership.

OIDC mode is `CTOSFIT_AUTH_MODE=oidc` plus `CTOSFIT_SECURITY_ISSUER_URI`, `CTOSFIT_SECURITY_JWK_SET_URI`, and `CTOSFIT_SECURITY_AUDIENCE`. The audience is required in that mode; an empty audience rejects every token. Local tokens use audience `ctosfit-api` and issuer `ctosfit-local`. Roles on the token select the route group. Tenant-owned data still requires an active box membership.

Health endpoint: http://localhost:8080/actuator/health

The `local` profile turns on generated API docs. Swagger UI is http://localhost:8080/swagger-ui.html. The OpenAPI document is http://localhost:8080/v3/api-docs (YAML at http://localhost:8080/v3/api-docs.yaml). The same switch is `CTOSFIT_OPENAPI_ENABLED=true`, which sets `ctosfit.openapi.enabled`. That property also enables springdoc and allows those paths through Spring Security. The default is false, so a deployment that does not set the variable does not serve the document or the UI. Leave it unset in production. The document describes bearer JWT authentication and does not contain signing secrets.

`docs/api/openapi.yaml` is the authored contract sketch. Swagger UI reflects the controllers in the running process.

The `local` profile loads `app/src/main/resources/application-local.properties` and uses the PostgreSQL instance from `docker-compose.yml`.

Import as a Gradle project and select JDK 25 as the Gradle JVM and project toolchain.
