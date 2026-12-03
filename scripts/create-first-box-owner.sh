#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: PGHOST=host PGDATABASE=database PGUSER=user $0 owner@example.com" >&2
  exit 2
fi

: "${PGDATABASE:?Set PGDATABASE to the target PostgreSQL database}"
: "${PGUSER:?Set PGUSER to the target PostgreSQL user}"
for tool in htpasswd psql; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Required command not found: $tool" >&2
    exit 2
  fi
done

owner_email="$1"

read -r -s -p "Password for $owner_email (at least 12 characters): " owner_password
echo >&2
if [[ ${#owner_password} -lt 12 ]]; then
  echo "Password must be at least 12 characters" >&2
  exit 2
fi

password_hash="$(printf '%s\n' "$owner_password" | htpasswd -niBC 12 owner | cut -d: -f2-)"
unset owner_password

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CTOSFIT_OWNER_EMAIL="$owner_email" \
  CTOSFIT_OWNER_BCRYPT_HASH="$password_hash" \
  psql -f "$script_dir/create-first-box-owner.sql"
