# Render development deployment

`render.yaml` defines the development environment as a Render Blueprint:

- `ctosfit-api-dev` is a Docker web service in Frankfurt. Its health check is `/actuator/health/readiness`.
- `ctosfit-web-dev` is a static site built from `web/`.
- `ctosfit-db-dev` is the PostgreSQL database the API reads.

OIDC values and signing configuration use `sync: false` and must be entered in Render without committing secret values. The browser client ID and redirect URI are public configuration; never add a browser client secret.

Both services set `autoDeployTrigger: off`. After a Blueprint sync, Render does not start a deploy when a commit lands on the linked branch. GitHub Actions is the only automatic deploy path, so a merge does not deploy twice.

The API Blueprint supplies the PostgreSQL host, port, database, username, and
password separately. Remove any obsolete `CTOSFIT_DATABASE_URL` override with
embedded credentials from the Render service. If one is still present, the
container uses the five Blueprint settings when all are available. For a custom
JDBC override, supply the username and password through the separate variables.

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
3. Fill the `sync: false` values for the API service and the web OIDC values.
4. Confirm the `RENDER_API_KEY` secret is present. Add `RENDER_SERVICE_ID_API` or `RENDER_SERVICE_ID_WEB` only when the name lookup should be skipped.
5. Merge to `main` and wait for CI and Quality to succeed. The Deploy workflow then starts both services. To deploy the current `main` commit by hand, run the Deploy workflow on `main`.
6. Verify `https://ctosfit-api-dev-jwm1.onrender.com/actuator/health/readiness` returns HTTP 200.

To roll back, redeploy an earlier successful deploy from the Render dashboard. The GitHub workflow deploys the tip of `main` after CI and Quality have succeeded for that commit.
