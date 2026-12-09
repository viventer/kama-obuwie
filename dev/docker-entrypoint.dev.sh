#!/bin/sh
set -eu

# node_modules lives in a volume. Reinstall when package-lock.json changed since
# the volume was filled.
if [ ! -x node_modules/.bin/next ] || ! cmp -s package-lock.json node_modules/.package-lock-stamp; then
  npm ci --no-audit --no-fund
  cp package-lock.json node_modules/.package-lock-stamp
fi

exec "$@"
