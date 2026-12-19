#!/usr/bin/env bash
# DevBucket setup hook: host-side node_modules, so agents can run tsc, lint and the
# hooks (tsx, firebase-admin) without Docker. Safe to repeat.
set -euo pipefail
cat >/dev/null # the hook input is not needed
if [ ! -x node_modules/.bin/next ] || [ ! -x node_modules/.bin/tsx ]; then
  npm ci --no-audit --no-fund
fi
