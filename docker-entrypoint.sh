#!/bin/sh
# Starts one process of a Browse Local instance (decision 0033): "web" (default), "worker", "migrate", "setup <setup.json> [options]",
# or "config list | restore <KEY> | clear <KEY>" to fix a setting from the admin settings page without signing in.
set -e
case "${1:-web}" in
  web)
    # Database changes in a new release apply on start (decision 0033).
    if [ -n "$DATABASE_URL" ]; then node --import tsx packages/db/src/migrate.ts; fi
    exec node apps/web/dist/server/entry.mjs ;;
  migrate) exec node --import tsx packages/db/src/migrate.ts ;;
  setup) shift; exec node --import tsx packages/db/src/setup-cli.ts "$@" ;;
  config) shift; exec node --import tsx packages/db/src/config-cli.ts "$@" ;;
  worker) exec node --import tsx apps/worker/src/index.ts ;;
  *) exec "$@" ;;
esac
