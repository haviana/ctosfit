#!/usr/bin/env bash
# Exercise the Render API deploy script without calling Render.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
script="$root/scripts/render-deploy.sh"
sha="0123456789abcdef0123456789abcdef01234567"
api_key="rnd-test-api-key-value"
api_name="ctosfit-api-dev-jwm1"
web_name="ctosfit-web-dev-jwm1"

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
mkdir -p "$tmpdir/state"

cat > "$tmpdir/curl" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
method="GET"
url=""
output=""
header_file=""
data_file=""
args=("$@")
i=0
while [[ "$i" -lt "${#args[@]}" ]]; do
  arg="${args[$i]}"
  case "$arg" in
    --request)
      method="${args[$((i + 1))]}"
      i=$((i + 2))
      ;;
    --output)
      output="${args[$((i + 1))]}"
      i=$((i + 2))
      ;;
    --header)
      value="${args[$((i + 1))]}"
      if [[ "$value" == @* ]]; then
        header_file="${value#@}"
      fi
      i=$((i + 2))
      ;;
    --data-binary)
      data_file="${args[$((i + 1))]}"
      data_file="${data_file#@}"
      i=$((i + 2))
      ;;
    --write-out|--max-time|--proto)
      i=$((i + 2))
      ;;
    --silent|--show-error)
      i=$((i + 1))
      ;;
    *)
      url="$arg"
      i=$((i + 1))
      ;;
  esac
done

if [[ -z "$header_file" || ! -f "$header_file" ]]; then
  echo "missing authorization header file" >&2
  exit 1
fi
auth_line="$(grep -m1 '^Authorization: Bearer [^[:space:]]' "$header_file" || true)"
if [[ -z "$auth_line" ]]; then
  echo "missing bearer token" >&2
  exit 1
fi
printf 'auth %s\n' "$auth_line" >> "${CURL_LOG:?}"
body=""
if [[ -n "$data_file" ]]; then
  body="$(cat "$data_file")"
fi
printf 'call %s %s %s\n' "$method" "$url" "$body" >> "${CURL_LOG:?}"

status="${CURL_HTTP_CODE:-200}"
response='{}'
case "$url" in
  *"name=ctosfit-api-dev-jwm1&limit=20&includePreviews=false")
    response="$(cat "${CURL_FIXTURE:?}/api-services.json")"
    ;;
  *"name=ctosfit-api-dev&limit=20&includePreviews=false")
    response="$(cat "${CURL_FIXTURE:?}/api-blueprint.json")"
    ;;
  *"name=ctosfit-web-dev-jwm1&limit=20&includePreviews=false")
    response="$(cat "${CURL_FIXTURE:?}/web-services.json")"
    ;;
  *"name=ctosfit-web-dev&limit=20&includePreviews=false")
    response="$(cat "${CURL_FIXTURE:?}/web-blueprint.json")"
    ;;
  *"/deploys/dep-api"|*"/deploys/dep-web")
    kind="web"
    [[ "$url" == *"/dep-api" ]] && kind="api"
    count_file="${CURL_STATE:?}/${kind}"
    count=0
    [[ -f "$count_file" ]] && count="$(cat "$count_file")"
    count=$((count + 1))
    printf '%s\n' "$count" > "$count_file"
    response="$(RENDER_POLL_KIND="$kind" RENDER_POLL_COUNT="$count" python3 - <<'PY'
import json
import os
kind = os.environ["RENDER_POLL_KIND"]
count = int(os.environ["RENDER_POLL_COUNT"])
mode = os.environ.get("CURL_POLL_MODE", "live")
if mode == "fail" and kind == "api":
    status = "build_failed"
elif mode == "building":
    status = "build_in_progress"
elif count == 1:
    status = "build_in_progress"
else:
    status = "live"
print(json.dumps({"id": f"dep-{kind}", "status": status}))
PY
)"
    ;;
  *"/services/srv-api/deploys")
    status="${CURL_POST_STATUS:-201}"
    response='{"id":"dep-api","status":"build_in_progress"}'
    ;;
  *"/services/srv-web/deploys")
    status="${CURL_POST_STATUS:-201}"
    response='{"id":"dep-web","status":"build_in_progress"}'
    ;;
  *"/services/srv-overrideapi/deploys")
    status="${CURL_POST_STATUS:-201}"
    response='{"id":"dep-api","status":"live"}'
    ;;
  *"/services/srv-overrideweb/deploys")
    status="${CURL_POST_STATUS:-201}"
    response='{"id":"dep-web","status":"live"}'
    ;;
esac

if [[ -n "$output" ]]; then
  printf '%s' "$response" > "$output"
fi
printf '%s' "$status"
EOF
chmod +x "$tmpdir/curl"

python3 - "$tmpdir/api-services.json" <<'PY'
import json, sys
json.dump([
    {"service": {"id": "srv-other", "name": "ctosfit-api-dev-jwm1-preview"}},
    {"service": {"id": "srv-api", "name": "ctosfit-api-dev-jwm1"}},
], open(sys.argv[1], "w"))
PY
python3 - "$tmpdir/web-services.json" <<'PY'
import json, sys
json.dump([
    {"service": {"id": "srv-web", "name": "ctosfit-web-dev-jwm1"}},
    {"service": {"id": "srv-web-extra", "name": "ctosfit-web-dev"}},
], open(sys.argv[1], "w"))
PY
printf '%s\n' '[]' > "$tmpdir/empty-services.json"
printf '%s\n' '[]' > "$tmpdir/api-blueprint.json"
printf '%s\n' '[]' > "$tmpdir/web-blueprint.json"

assert_key_hidden() {
  local output="$1"
  local visible
  visible="$(printf '%s\n' "$output" | grep -v '^::add-mask::' || true)"
  if printf '%s\n' "$visible" | grep -F "$api_key" >/dev/null; then
    echo "API key leaked to the log" >&2
    exit 1
  fi
}

run_deploy() {
  local code=0
  : >"$tmpdir/curl.log"
  rm -f "$tmpdir/state/api" "$tmpdir/state/web"
  PATH="$tmpdir:$PATH" \
    CURL_LOG="$tmpdir/curl.log" \
    CURL_STATE="$tmpdir/state" \
    CURL_FIXTURE="$tmpdir" \
    RENDER_DEPLOY_POLL_INTERVAL_SECONDS=0 \
    RENDER_DEPLOY_TIMEOUT_SECONDS=900 \
    "$@" >"$tmpdir/out" 2>"$tmpdir/err" || code=$?
  cat "$tmpdir/out" "$tmpdir/err"
  return "$code"
}

set +e
output="$(run_deploy env -u RENDER_API_KEY bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "Missing GitHub Actions secret RENDER_API_KEY" >/dev/null
[[ ! -s "$tmpdir/curl.log" ]]

set +e
output="$(run_deploy env RENDER_API_KEY="rnd secret with spaces" bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "RENDER_API_KEY must be a single-line value" >/dev/null
assert_key_hidden "$output"
if printf '%s\n' "$output" | grep -F "rnd secret" >/dev/null; then
  echo "Rejected API key leaked to the log" >&2
  exit 1
fi

output="$(run_deploy env RENDER_API_KEY="$api_key" bash "$script" "$sha")"
assert_key_hidden "$output"
printf '%s\n' "$output" | grep -F "Resolved ${api_name} to srv-api and ${web_name} to srv-web." >/dev/null
printf '%s\n' "$output" | grep -F "dep-api" >/dev/null
printf '%s\n' "$output" | grep -F "is live" >/dev/null
grep -F "Authorization: Bearer ${api_key}" "$tmpdir/curl.log" >/dev/null
grep -F "GET https://api.render.com/v1/services?name=${api_name}&limit=20&includePreviews=false" "$tmpdir/curl.log" >/dev/null
grep -F "GET https://api.render.com/v1/services?name=${web_name}&limit=20&includePreviews=false" "$tmpdir/curl.log" >/dev/null
grep -F "POST https://api.render.com/v1/services/srv-api/deploys {\"commitId\": \"${sha}\", \"clearCache\": \"do_not_clear\"}" "$tmpdir/curl.log" >/dev/null
grep -F "POST https://api.render.com/v1/services/srv-web/deploys {\"commitId\": \"${sha}\", \"clearCache\": \"do_not_clear\"}" "$tmpdir/curl.log" >/dev/null
[[ "$(grep -c 'GET https://api.render.com/v1/services/srv-api/deploys/dep-api' "$tmpdir/curl.log")" -eq 2 ]]
api_post_line="$(grep -n 'POST https://api.render.com/v1/services/srv-api/deploys ' "$tmpdir/curl.log" | head -n 1 | cut -d: -f1)"
web_post_line="$(grep -n 'POST https://api.render.com/v1/services/srv-web/deploys ' "$tmpdir/curl.log" | head -n 1 | cut -d: -f1)"
api_live_line="$(grep -n 'GET https://api.render.com/v1/services/srv-api/deploys/dep-api' "$tmpdir/curl.log" | tail -n 1 | cut -d: -f1)"
[[ "$api_post_line" -lt "$api_live_line" && "$api_live_line" -lt "$web_post_line" ]]

printf '%s\n' '[]' > "$tmpdir/api-services.json"
printf '%s\n' '[]' > "$tmpdir/web-services.json"
python3 - "$tmpdir/api-blueprint.json" <<'PY'
import json, sys
json.dump([{"service": {"id": "srv-api", "name": "ctosfit-api-dev", "slug": "ctosfit-api-dev-jwm1"}}], open(sys.argv[1], "w"))
PY
python3 - "$tmpdir/web-blueprint.json" <<'PY'
import json, sys
json.dump([{"service": {"id": "srv-web", "name": "ctosfit-web-dev", "slug": "ctosfit-web-dev-jwm1"}}], open(sys.argv[1], "w"))
PY
output="$(run_deploy env RENDER_API_KEY="$api_key" bash "$script" "$sha")"
assert_key_hidden "$output"
printf '%s\n' "$output" | grep -F "Resolved ${api_name} to srv-api and ${web_name} to srv-web." >/dev/null
grep -F "name=ctosfit-api-dev&limit=20&includePreviews=false" "$tmpdir/curl.log" >/dev/null
python3 - "$tmpdir/api-services.json" <<'PY'
import json, sys
json.dump([
    {"service": {"id": "srv-other", "name": "ctosfit-api-dev-jwm1-preview"}},
    {"service": {"id": "srv-api", "name": "ctosfit-api-dev-jwm1"}},
], open(sys.argv[1], "w"))
PY
python3 - "$tmpdir/web-services.json" <<'PY'
import json, sys
json.dump([
    {"service": {"id": "srv-web", "name": "ctosfit-web-dev-jwm1"}},
    {"service": {"id": "srv-web-extra", "name": "ctosfit-web-dev"}},
], open(sys.argv[1], "w"))
PY
printf '%s\n' '[]' > "$tmpdir/api-blueprint.json"
printf '%s\n' '[]' > "$tmpdir/web-blueprint.json"

set +e
output="$(run_deploy env RENDER_API_KEY="$api_key" CURL_POST_STATUS=500 bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "Render deploy for ${api_name} returned HTTP 500." >/dev/null
assert_key_hidden "$output"
if grep -F "/services/srv-web/deploys" "$tmpdir/curl.log" >/dev/null; then
  echo "Web deploy was triggered after the API deploy failed" >&2
  exit 1
fi

cp "$tmpdir/empty-services.json" "$tmpdir/api-services.json"
cp "$tmpdir/empty-services.json" "$tmpdir/api-blueprint.json"
set +e
output="$(run_deploy env RENDER_API_KEY="$api_key" bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "exactly one service named ${api_name}" >/dev/null
assert_key_hidden "$output"
python3 - "$tmpdir/api-services.json" <<'PY'
import json, sys
json.dump([
    {"service": {"id": "srv-other", "name": "ctosfit-api-dev-jwm1-preview"}},
    {"service": {"id": "srv-api", "name": "ctosfit-api-dev-jwm1"}},
], open(sys.argv[1], "w"))
PY

output="$(run_deploy env RENDER_API_KEY="$api_key" RENDER_SERVICE_ID_API=srv-overrideapi RENDER_SERVICE_ID_WEB=srv-overrideweb bash "$script" "$sha")"
assert_key_hidden "$output"
if grep -F "/v1/services?name=" "$tmpdir/curl.log" >/dev/null; then
  echo "Service lookup ran even though ids were overridden" >&2
  exit 1
fi
grep -F "POST https://api.render.com/v1/services/srv-overrideapi/deploys" "$tmpdir/curl.log" >/dev/null
grep -F "POST https://api.render.com/v1/services/srv-overrideweb/deploys" "$tmpdir/curl.log" >/dev/null

set +e
output="$(run_deploy env RENDER_API_KEY="$api_key" CURL_POLL_MODE=fail bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "dep-api for ${api_name} finished with status build_failed." >/dev/null
assert_key_hidden "$output"

set +e
output="$(run_deploy env RENDER_API_KEY="$api_key" CURL_POLL_MODE=building RENDER_DEPLOY_TIMEOUT_SECONDS=0 bash "$script" "$sha")"
status=$?
set -e
[[ "$status" -ne 0 ]]
printf '%s\n' "$output" | grep -F "still build_in_progress after 0s." >/dev/null
assert_key_hidden "$output"

echo "render deploy script checks passed"
