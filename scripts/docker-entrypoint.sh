#!/bin/sh
set -eu

database_url=${CTOSFIT_DATABASE_URL:-}

case "$database_url" in
    jdbc:postgresql://*|postgresql://*|postgres://*)
        authority=${database_url#*://}
        authority=${authority%%[/?#]*}
        case "$authority" in
            *@*)
                # Render supplies the same connection as separate fields in the Blueprint.
                if [ -z "${CTOSFIT_DATABASE_HOST:-}" ] ||
                   [ -z "${CTOSFIT_DATABASE_PORT:-}" ] ||
                   [ -z "${CTOSFIT_DATABASE_NAME:-}" ] ||
                   [ -z "${CTOSFIT_DATABASE_USERNAME:-}" ] ||
                   [ -z "${CTOSFIT_DATABASE_PASSWORD:-}" ]; then
                    printf '%s\n' 'PostgreSQL URLs with embedded credentials require the separate CTOSFIT_DATABASE_* fields.' >&2
                    exit 1
                fi
                unset CTOSFIT_DATABASE_URL
                ;;
            *)
                export CTOSFIT_DATABASE_URL="jdbc:postgresql://${database_url#*://}"
                ;;
        esac
        ;;
    "") unset CTOSFIT_DATABASE_URL ;;
    jdbc:postgresql:*) ;;
    *)
        printf '%s\n' 'CTOSFIT_DATABASE_URL must use a PostgreSQL URL.' >&2
        exit 1
        ;;
esac

# JAVA_OPTS intentionally expands to separate JVM arguments.
exec java ${JAVA_OPTS:-} "-Dserver.port=${PORT:-10000}" -jar /app/ctosfit.jar
