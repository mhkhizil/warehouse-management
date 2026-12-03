#!/bin/sh
# Applies pending Prisma migrations, then starts the API.
# Set RUN_MIGRATIONS=false to start without touching the schema.
set -eu

log() {
  printf '[entrypoint] %s\n' "$*"
}

if [ "${RUN_MIGRATIONS:-true}" = 'true' ]; then
  if [ -d prisma/migrations ] && [ -n "$(ls -A prisma/migrations 2>/dev/null || true)" ]; then
    log 'applying pending database migrations'
    if ! ./node_modules/.bin/prisma migrate deploy; then
      log 'database migrations failed'
      log 'check DATABASE_URL and database availability, or set RUN_MIGRATIONS=false to skip'
      exit 1
    fi
  else
    log 'no prisma/migrations directory found - skipping migrations'
  fi
else
  log 'RUN_MIGRATIONS is not "true" - skipping migrations'
fi

log "starting: $*"
exec "$@"
