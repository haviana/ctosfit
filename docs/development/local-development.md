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

Configure `CTOSFIT_SECURITY_ISSUER_URI`, `CTOSFIT_SECURITY_JWK_SET_URI`, and `CTOSFIT_SECURITY_AUDIENCE` for the OIDC provider. The API defaults to the audience `ctosfit-api`; tokens from the configured issuer must include that audience. Roles are resolved from active box memberships on each request, so the provider does not need a global application-role claim.

Health endpoint: http://localhost:8080/actuator/health

The `local` profile loads `app/src/main/resources/application-local.properties` and uses the PostgreSQL instance from `docker-compose.yml`.

Import as a Gradle project and select JDK 25 as the Gradle JVM and project toolchain.
