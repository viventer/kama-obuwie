#!/usr/bin/env bash
# Runs scripts/devbucket/hook.ts on Node 22 (firebase-admin's JWT dependency does not
# load on newer Node). Usage: hook.sh beforeUp|addressChanged|destroy, input on stdin.
set -euo pipefail
node_bin=""
if command -v node >/dev/null 2>&1; then
  case "$(node -v 2>/dev/null || true)" in v22.*) node_bin="$(command -v node)" ;; esac
fi
if [ -z "$node_bin" ]; then
  for candidate in "$HOME"/.nvm/versions/node/v22.*/bin/node; do
    [ -x "$candidate" ] && node_bin="$candidate"
  done
fi
if [ -z "$node_bin" ]; then
  echo "Node 22 is required (firebase-admin). Found: $(node -v 2>/dev/null || echo none)." >&2
  exit 1
fi
exec "$node_bin" --import tsx scripts/devbucket/hook.ts "$@"
