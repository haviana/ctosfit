---
name: code-review
description: Independently review Ctosfit changes for correctness, tenant isolation, regressions and deployment failures before merge.
---

# Independent code review

Read the acceptance criteria, full diff and affected callers. Check server-side authorization and tenant scope, immutable workout publications, typed results, data integrity, API compatibility and failure handling. Look for tests that exercise the changed behavior and the failure case.

## Follow the changed behavior into deployment

Decide whether the diff can affect packaging, startup, migrations, browser configuration or rollout. Application code can introduce a new runtime dependency without touching a deployment file. For a prose-only edit with no change to operational instructions, a content and link review is sufficient.

For each affected path, compare what CI actually exercises with what Render builds and runs. Use [the deployment runbook](../../docs/operations/render-dev.md), [the Blueprint](../../render.yaml) and the files they reference. The runbook documents settings managed in the dashboard. Use synthetic values with the same format for local verification.

| Affected path | Evidence to look for |
| --- | --- |
| API packaging or startup | Build from the Dockerfile's context. Start the resulting image with the affected settings and a disposable PostgreSQL instance. Check that Flyway finishes and the configured readiness path returns HTTP 200 on the injected port. A Gradle build alone leaves the entrypoint and runtime configuration untested. |
| Datasource or schema | Exercise the supported connection format that changed, including a provider URL with embedded credentials when applicable. For migration changes, upgrade a disposable database from the previous schema and check compatibility with the versions running during rollout or rollback. |
| Web build or browser configuration | Run the Blueprint's clean install and build from its configured directory using the committed lockfile and representative public build-time settings. Verify the configured publish directory contains the entry page. For API URL, routing or auth changes, exercise the affected path from the built site. |
| Deploy orchestration | Trace the target SHA through CI and Quality to the API deploy, then the web deploy. For changes to the Render script run `bash scripts/render-deploy.test.sh`, which uses fake HTTP responses. Review deployment behavior without triggering a live release. |

Use existing results for the reviewed revision when they cover the affected path. Otherwise run the smallest representative local check available. If a necessary check cannot run, identify the unverified behavior, the missing prerequisite and the exact check that would resolve it. A diff-only reviewer can flag a visible mismatch and request this evidence.

## Report the decision

Lead with blocking findings. Give the severity, file and line, failure scenario, impact and fix for each. Record the reviewed revision, commands or CI jobs and outcomes, and any remaining verification gaps. Distinguish a reproduced failure from a missing check. After a fix, review the updated diff and verify the failing path again.

Keep review independent. Human approval and required checks still apply.
