# Render development deployment

`render.yaml` defines the development environment as a Render Blueprint:

- `ctosfit-api-dev` is a Docker web service in Frankfurt. Its health check is `/actuator/health/readiness`.
- `ctosfit-web-dev` is a static site built from `web/`.
- `ctosfit-db-dev` is the PostgreSQL database the API reads.

The development API uses local accounts (`CTOSFIT_AUTH_MODE=local`). `CTOSFIT_AUTH_JWT_SECRET` is marked `generateValue` so a Blueprint sync can create it. This Blueprint is not synced to the live services, so the dashboard is the source of truth until someone syncs it. Set the secret by hand on `ctosfit-api-dev` to a random value of at least 32 bytes. Set `CTOSFIT_BOOTSTRAP_ADMIN_EMAIL` and `CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD` there as well (`sync: false`, at least 12 characters). `CTOSFIT_WEB_ALLOWED_ORIGINS` and `CTOSFIT_WEB_PUBLIC_URL` are `https://ctosfit-web-dev-jwm1.onrender.com`. The web service needs `VITE_AUTH_MODE=local` at build time, so changing it requires a new static build.

Leave `CTOSFIT_OIDC_ENABLED` false. OIDC issuer, JWK, and audience values stay `sync: false` for a later provider switch. Never commit the JWT secret, the bootstrap password, or a client secret.

Leave `CTOSFIT_OPENAPI_ENABLED` unset or `false`. The API then refuses `/v3/api-docs` and Swagger UI. Set it to `true` only for a temporary look at the route map, then turn it off again. Do not put a JWT secret or client secret into the OpenAPI description.

`render.yaml` wires the database through separate `fromDatabase` properties: host, port, database, user, and password. Those become `CTOSFIT_DATABASE_HOST`, `CTOSFIT_DATABASE_PORT`, `CTOSFIT_DATABASE_NAME`, `CTOSFIT_DATABASE_USERNAME`, and `CTOSFIT_DATABASE_PASSWORD`. The API then builds `jdbc:postgresql://host:port/database` and passes the user and password as their own datasource settings. Flyway uses that same datasource.

If the live service instead has `CTOSFIT_DATABASE_URL` set to Render's connection string (`postgresql://user:password@host/database`, with the port when Render includes one, or the same value already prefixed with `jdbc:`), the app splits the user and password out of that string at startup and uses port 5432 when the string omits it. It does not print the URL or the password. A Blueprint sync is not required for this. Leave the dashboard variables as they are when `CTOSFIT_DATABASE_URL` is that connection string and the username and password variables are unset. An explicit `CTOSFIT_DATABASE_USERNAME` or `CTOSFIT_DATABASE_PASSWORD` overrides the value embedded in the URL, so do not set those two to a different account.

Both services set `autoDeployTrigger: off`. After a Blueprint sync, Render does not start a deploy when a commit lands on the linked branch. GitHub Actions is the only automatic deploy path, so a merge does not deploy twice.

## Deploy from GitHub Actions

The Deploy workflow starts after both the CI and Quality workflows have succeeded for the same push to `main`. The web build and tests live in Quality, so a green CI run is not enough on its own. It can also be started by hand from the Actions tab: open Deploy, choose **Run workflow**, and select `main`. A manual run deploys only when those two workflows already succeeded for the current `main` commit. Re-running an older CI or Quality workflow does not deploy once `main` has moved on.

The job uses the Render REST API. It selects `ctosfit-api-dev-jwm1` and `ctosfit-web-dev-jwm1` when that string is the service name or slug, and it also selects the Blueprint service `ctosfit-api-dev` or `ctosfit-web-dev` when that service is the one Render exposed at the suffixed host. It then POSTs `/v1/services/{serviceId}/deploys` with that commit SHA and `clearCache` set to `do_not_clear`. The web deploy starts only after the API deploy is live. Each deploy is watched for about 15 minutes. A response outside HTTP 2xx, or a failed deploy, fails the job. The API key stays in a repository secret and is masked in the log.

Add this Actions secret (Settings > Secrets and variables > Actions):

| Secret | Purpose |
| --- | --- |
| `RENDER_API_KEY` | Render API key with Services Read and Deploys Read + Run. It does not need env-var access. |

The key is a credential. Do not print it, commit it, or paste it into the workflow file. If it is missing, the job fails and names `RENDER_API_KEY`. Delete any deploy hooks on these two services in Render so an old hook cannot start a deploy outside this workflow.

Optional repository variables override the name lookup when a service id is already known:

| Variable | Service |
| --- | --- |
| `RENDER_SERVICE_ID_API` | `ctosfit-api-dev-jwm1` |
| `RENDER_SERVICE_ID_WEB` | `ctosfit-web-dev-jwm1` |

## Deployment checklist

1. Push `render.yaml` and `Dockerfile` to the intended branch.
2. Create or update the Blueprint in the confirmed Render workspace. After the sync, confirm both services keep automatic deploys off.
3. On the API service, set `CTOSFIT_AUTH_JWT_SECRET` (32 bytes or more), `CTOSFIT_BOOTSTRAP_ADMIN_EMAIL`, and `CTOSFIT_BOOTSTRAP_ADMIN_PASSWORD`. Confirm `CTOSFIT_AUTH_MODE=local`, the web origin on `CTOSFIT_WEB_ALLOWED_ORIGINS`, and `CTOSFIT_WEB_PUBLIC_URL`. On the web service, set `VITE_AUTH_MODE=local` and rebuild. Leave OIDC disabled and leave `CTOSFIT_OPENAPI_ENABLED` false.
4. Confirm the `RENDER_API_KEY` secret is present. Add `RENDER_SERVICE_ID_API` or `RENDER_SERVICE_ID_WEB` only when the name lookup should be skipped.
5. Merge to `main` and wait for CI and Quality to succeed. The Deploy workflow then starts both services. To deploy the current `main` commit by hand, run the Deploy workflow on `main`.
6. Verify `https://ctosfit-api-dev-jwm1.onrender.com/actuator/health/readiness` returns HTTP 200.

To roll back, redeploy an earlier successful deploy from the Render dashboard. The GitHub workflow deploys the tip of `main` after CI and Quality have succeeded for that commit.
