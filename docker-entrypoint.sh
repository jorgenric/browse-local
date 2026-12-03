#!/bin/sh
# Starts one process of a Browse Local instance (decision 0033): "web" (default) or "worker".
set -e
case "${1:-web}" in
  web) exec node apps/web/dist/server/entry.mjs ;;
  worker) exec node --import tsx apps/worker/src/index.ts ;;
  *) exec "$@" ;;
esac
