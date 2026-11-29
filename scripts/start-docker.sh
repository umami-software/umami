#!/bin/sh
# Container startup: run the one-shot DB check/migration and tracker update, then
# exec the long-running server so it replaces this shell as PID 1.
#
# This avoids `npm-run-all` keeping idle `npm`/`npm-run-all` parent processes
# resident for the lifetime of the container (each a full Node VM holding tens
# of MiB of anonymous memory). `exec` leaves a single `node server.js` process.
#
# PATH is extended so check-db.js's `prisma migrate deploy` resolves the prisma
# CLI from node_modules/.bin the way `npm run` would have injected it.
set -e
export PATH="$PWD/node_modules/.bin:$PATH"

node scripts/check-db.js
node scripts/update-tracker.js

# Next's standalone server binds to $HOSTNAME. Some runtimes (e.g. Podman pods
# and Kubernetes) inject the container's OS hostname into $HOSTNAME, which
# binds only to the pod IP and breaks localhost healthchecks. Fall back to
# 0.0.0.0 when $HOSTNAME is unset/empty or matches the container hostname,
# while preserving explicit overrides such as HOSTNAME=:: for dual-stack IPv6.
if [ -z "${HOSTNAME:-}" ] || [ "$HOSTNAME" = "$(uname -n 2>/dev/null || true)" ]; then
  HOSTNAME=0.0.0.0
fi
export HOSTNAME
exec node server.js
