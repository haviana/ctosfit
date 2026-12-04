# Backend module boundaries

Ownership below is still the rule. The implemented layout, including which modules already contain HTTP and JDBC adapters, is in [system architecture](system.md). `performance` has no sources yet. Personal bests are implemented in `results`.

The Gradle build is a modular monolith: `app` is the single Spring Boot entry point and the six domain modules are Kotlin/JVM libraries. The app depends on each module; domain modules do not depend on the app or on one another.

| Gradle project | Owns | Boundary guidance |
| --- | --- | --- |
| `:identity` | Users, authentication integration, box memberships and roles | Own authentication and membership rules; do not depend on box internals. |
| `:box` | Box profile, configuration and tenant settings | Own tenant identity/configuration; authorization must use trusted membership context. |
| `:exercise` | Exercise catalogue and movement metadata | Own exercise definitions and archive semantics; expose application interfaces for consumers. |
| `:programming` | Workout drafts, templates, scheduling and immutable publication snapshots | Own authoring and publication rules; refer to exercise data through public contracts. |
| `:results` | Athlete submissions and typed scores | Own result validation and score semantics; refer to publications through stable contracts. |
| `:performance` | Benchmarks, comparable metrics and derived personal records | Own derivation and comparison rules; source results remain authoritative. |

## Dependency rules

- `app` may assemble modules and provide Spring, HTTP and persistence adapters.
- Domain and application code belongs in the named module, not in `app`.
- A module must not import another module's internal package or repository. Cross-module calls use an explicitly published application interface or event.
- Domain rules should remain independent of Spring, HTTP and persistence frameworks where practical.
- Shared primitives require a specific cross-module use case; avoid creating a general-purpose dumping ground.

`identity` and `box` do not depend on Spring. `exercise`, `programming`, and `results` depend on Spring Web because their HTTP adapters live in those modules. JDBC adapters and the Flyway schema already exist. Cross-module calls are wired in `app` through inbound ports, as described in [system architecture](system.md).
