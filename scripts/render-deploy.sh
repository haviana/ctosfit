#!/usr/bin/env bash
# Deploy the development API and web services with the Render REST API.
# RENDER_API_KEY is a credential. This script masks it and never prints it.
set -euo pipefail

sha="${1:-}"
if [[ ! "$sha" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "::error::Refusing to deploy because the commit SHA is missing or not a 40-character hex value."
  exit 1
fi

api_service="ctosfit-api-dev-jwm1"
api_blueprint="ctosfit-api-dev"
web_service="ctosfit-web-dev-jwm1"
web_blueprint="ctosfit-web-dev"
poll_interval="${RENDER_DEPLOY_POLL_INTERVAL_SECONDS:-15}"
poll_timeout="${RENDER_DEPLOY_TIMEOUT_SECONDS:-900}"
header_file=""
api_body=""

cleanup() {
  if [[ -n "$header_file" ]]; then
    rm -f "$header_file"
  fi
  if [[ -n "$api_body" ]]; then
    rm -f "$api_body"
  fi
}
trap cleanup EXIT

log() {
  printf '%s\n' "$*" >&2
}

if [[ -z "${RENDER_API_KEY:-}" ]]; then
  log "::error::Missing GitHub Actions secret RENDER_API_KEY. Add it under Settings > Secrets and variables > Actions. The key needs Services Read and Deploys Read + Run."
  exit 1
fi
if [[ "${RENDER_API_KEY}" =~ [[:space:]] ]]; then
  log "::error::GitHub Actions secret RENDER_API_KEY must be a single-line value with no spaces. Replace the secret."
  exit 1
fi
printf '::add-mask::%s\n' "$RENDER_API_KEY"

header_file="$(mktemp)"
chmod 600 "$header_file"
printf 'Authorization: Bearer %s\n' "$RENDER_API_KEY" > "$header_file"

if [[ ! "$poll_interval" =~ ^[0-9]+$ || ! "$poll_timeout" =~ ^[0-9]+$ ]]; then
  log "::error::RENDER_DEPLOY_POLL_INTERVAL_SECONDS and RENDER_DEPLOY_TIMEOUT_SECONDS must be whole seconds."
  exit 1
fi

api_request() {
  local method="$1"
  local url="$2"
  local data_file="${3:-}"
  local err_file
  api_body="$(mktemp)"
  err_file="$(mktemp)"
  local -a curl_args=(
    --silent
    --output "$api_body"
    --write-out '%{http_code}'
    --request "$method"
    --max-time 60
    --proto '=https'
    --header "@${header_file}"
    --header "Accept: application/json"
  )
  if [[ -n "$data_file" ]]; then
    curl_args+=(--header "Content-Type: application/json" --data-binary "@${data_file}")
  fi
  # curl can include request details in its own error text. Keep that off the log.
  api_status="$(curl "${curl_args[@]}" "$url" 2>"$err_file" || true)"
  rm -f "$err_file"
}

require_http_success() {
  local action="$1"
  if [[ ! "$api_status" =~ ^[0-9]{3}$ || "$api_status" -lt 200 || "$api_status" -ge 300 ]]; then
    if [[ -z "$api_status" || "$api_status" == "000" ]]; then
      log "::error::${action} failed before receiving an HTTP status. Check RENDER_API_KEY and Render."
    else
      log "::error::${action} returned HTTP ${api_status}."
    fi
    exit 1
  fi
}

require_service_id() {
  local label="$1"
  local value="$2"
  if [[ ! "$value" =~ ^srv-[A-Za-z0-9]+$ ]]; then
    log "::error::${label} must be a Render service id such as srv-abc123."
    exit 1
  fi
}

resolve_service_id() {
  local service_name="$1"
  local blueprint_name="$2"
  local override="$3"
  local override_label="$4"
  if [[ -n "$override" ]]; then
    require_service_id "$override_label" "$override"
    printf '%s\n' "$override"
    return 0
  fi
  local match_file query_name query url cursor page
  match_file="$(mktemp)"
  for query_name in "$service_name" "$blueprint_name"; do
    cursor=""
    for page in 1 2 3 4 5; do
      query="$(python3 -c 'import urllib.parse,sys; params=[("name", sys.argv[1]), ("limit", "20"), ("includePreviews", "false")];
cursor=sys.argv[2]
if cursor:
    params.append(("cursor", cursor))
print(urllib.parse.urlencode(params))' "$query_name" "$cursor")"
      url="https://api.render.com/v1/services?${query}"
      api_request GET "$url"
      require_http_success "Render service lookup for ${query_name}"
      cursor="$(python3 - "$api_body" "$match_file" "$service_name" "$blueprint_name" <<'PY'
import json
import sys

path, match_path, service_name, _blueprint_name = sys.argv[1:5]
with open(path, encoding="utf-8") as handle:
    payload = json.load(handle)
if isinstance(payload, dict):
    payload = payload.get("items") or payload.get("services") or [payload]
next_cursor = ""
with open(match_path, "a", encoding="utf-8") as matches:
    for item in payload:
        if not isinstance(item, dict):
            continue
        service = item.get("service", item)
        if not isinstance(service, dict) or not isinstance(service.get("id"), str):
            continue
        name = service.get("name")
        slug = service.get("slug")
        if name == service_name or slug == service_name:
            print(service["id"], file=matches)
        if isinstance(item.get("cursor"), str):
            next_cursor = item["cursor"]
if len(payload) < 20:
    next_cursor = ""
print(next_cursor)
PY
)"
      rm -f "$api_body"
      api_body=""
      [[ -z "$cursor" ]] && break
    done
    if [[ -s "$match_file" ]]; then
      break
    fi
  done
  local found
  found="$(sort -u "$match_file")"
  rm -f "$match_file"
  if [[ -z "$found" || "$(printf '%s\n' "$found" | wc -l)" -ne 1 ]]; then
    log "::error::Render did not return exactly one service named ${service_name}. Set ${override_label} to that service id, or check the service name."
    exit 1
  fi
  require_service_id "$service_name" "$found"
  printf '%s\n' "$found"
}

trigger_deploy() {
  local service_label="$1"
  local service_id="$2"
  local body_file deploy_id deploy_status
  body_file="$(mktemp)"
  python3 -c 'import json,sys; json.dump({"commitId": sys.argv[1], "clearCache": "do_not_clear"}, sys.stdout)' "$sha" > "$body_file"
  api_request POST "https://api.render.com/v1/services/${service_id}/deploys" "$body_file"
  rm -f "$body_file"
  require_http_success "Render deploy for ${service_label}"
  if ! IFS=$'\t' read -r deploy_id deploy_status < <(python3 - "$api_body" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    payload = json.load(handle)
deploy = payload.get("deploy", payload) if isinstance(payload, dict) else None
if not isinstance(deploy, dict) or not isinstance(deploy.get("id"), str) or not deploy["id"]:
    sys.exit(1)
print(f"{deploy['id']}\t{deploy.get('status') or ''}")
PY
  ); then
    log "::error::Render accepted the deploy for ${service_label} but did not return a deploy id."
    exit 1
  fi
  rm -f "$api_body"
  api_body=""
  if [[ ! "$deploy_id" =~ ^dep-[A-Za-z0-9]+$ ]]; then
    log "::error::Render returned an unexpected deploy id for ${service_label}."
    exit 1
  fi
  log "Render accepted the deploy for ${service_label} (${deploy_id}, HTTP ${api_status}, status ${deploy_status:-unknown})."
  printf '%s\n' "$deploy_id"
}

deploy_status() {
  local service_id="$1"
  local deploy_id="$2"
  local status_line
  api_request GET "https://api.render.com/v1/services/${service_id}/deploys/${deploy_id}"
  require_http_success "Render deploy status for ${deploy_id}"
  if ! status_line="$(python3 - "$api_body" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    payload = json.load(handle)
deploy = payload.get("deploy", payload) if isinstance(payload, dict) else None
if not isinstance(deploy, dict):
    sys.exit(1)
print(deploy.get("status") or "")
PY
  )"; then
    log "::error::Render deploy status for ${deploy_id} was not a deploy document."
    exit 1
  fi
  rm -f "$api_body"
  api_body=""
  printf '%s\n' "$status_line"
}

wait_for_deploy() {
  local service_label="$1"
  local service_id="$2"
  local deploy_id="$3"
  local deadline status
  deadline="$((SECONDS + poll_timeout))"
  while true; do
    status="$(deploy_status "$service_id" "$deploy_id")"
    case "$status" in
      live)
        log "Render deploy ${deploy_id} for ${service_label} is live."
        return 0
        ;;
      build_failed|update_failed|canceled|cancelled|pre_deploy_failed|deactivated)
        log "::error::Render deploy ${deploy_id} for ${service_label} finished with status ${status}."
        exit 1
        ;;
    esac
    if (( SECONDS >= deadline )); then
      log "::error::Render deploy ${deploy_id} for ${service_label} was still ${status:-unknown} after ${poll_timeout}s."
      exit 1
    fi
    sleep "$poll_interval"
  done
}

api_service_id="$(resolve_service_id "$api_service" "$api_blueprint" "${RENDER_SERVICE_ID_API:-}" "RENDER_SERVICE_ID_API")"
web_service_id="$(resolve_service_id "$web_service" "$web_blueprint" "${RENDER_SERVICE_ID_WEB:-}" "RENDER_SERVICE_ID_WEB")"
log "Resolved ${api_service} to ${api_service_id} and ${web_service} to ${web_service_id}."

api_deploy_id="$(trigger_deploy "$api_service" "$api_service_id" | tail -n 1)"
wait_for_deploy "$api_service" "$api_service_id" "$api_deploy_id"
web_deploy_id="$(trigger_deploy "$web_service" "$web_service_id" | tail -n 1)"
wait_for_deploy "$web_service" "$web_service_id" "$web_deploy_id"
