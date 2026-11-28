#!/bin/sh
set -eu

root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
entrypoint="$root/scripts/docker-entrypoint.sh"
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT

cat > "$fixture/java" <<'JAVA'
#!/bin/sh
printf '%s\n' "${CTOSFIT_DATABASE_URL-<unset>}" "$@"
JAVA
chmod +x "$fixture/java"

run() {
    env -i PATH="$fixture:$PATH" "$@" sh "$entrypoint"
}

first_line() {
    sed -n '1p'
}

legacy_url='postgresql://fixture:synthetic-password@obsolete-host:5432/fixture'
result=$(run CTOSFIT_DATABASE_URL="$legacy_url" CTOSFIT_DATABASE_HOST=db CTOSFIT_DATABASE_PORT=5432 \
    CTOSFIT_DATABASE_NAME=fixture CTOSFIT_DATABASE_USERNAME=fixture CTOSFIT_DATABASE_PASSWORD=split-password \
    PORT=18888 JAVA_OPTS='-Xmx256m -Dfixture=true')
[ "$result" = '<unset>
-Xmx256m
-Dfixture=true
-Dserver.port=18888
-jar
/app/ctosfit.jar' ]

if result=$(run CTOSFIT_DATABASE_URL="jdbc:$legacy_url" CTOSFIT_DATABASE_HOST=db 2>&1); then
    printf '%s\n' 'Expected rejection with incomplete separate settings.' >&2
    exit 1
fi
[ "$result" = 'PostgreSQL URLs with embedded credentials require the separate CTOSFIT_DATABASE_* fields.' ]

[ "$(run CTOSFIT_DATABASE_URL='jdbc:postgresql://db:5432/app?ApplicationName=a@b' | first_line)" = \
    'jdbc:postgresql://db:5432/app?ApplicationName=a@b' ]
[ "$(run CTOSFIT_DATABASE_URL='postgresql://db:5432/app' | first_line)" = 'jdbc:postgresql://db:5432/app' ]
[ "$(run CTOSFIT_DATABASE_URL='postgres://db:5432/app' | first_line)" = 'jdbc:postgresql://db:5432/app' ]
[ "$(run CTOSFIT_DATABASE_URL='jdbc:postgresql:app' | first_line)" = 'jdbc:postgresql:app' ]
[ "$(run | first_line)" = '<unset>' ]
[ "$(run CTOSFIT_DATABASE_URL= CTOSFIT_DATABASE_HOST=db CTOSFIT_DATABASE_PORT=5432 \
    CTOSFIT_DATABASE_NAME=fixture CTOSFIT_DATABASE_USERNAME=fixture CTOSFIT_DATABASE_PASSWORD=split-password \
    | first_line)" = '<unset>' ]

printf '%s\n' 'Docker entrypoint regression checks passed.'
