#!/usr/bin/env bash
# Local L1 gate: types, lint, unit, integration, build.
# Sandbox and Playwright stay outside this script (they need live sandboxes and the dev-stack).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

node_major="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$node_major" != 22 ]; then
  echo "check: Node 22 required, found $(node -v)" >&2
  exit 1
fi

if [ ! -S /var/run/docker.sock ] && [ -S "${HOME}/.docker/desktop/docker.sock" ]; then
  export DOCKER_HOST="unix://${HOME}/.docker/desktop/docker.sock"
fi

npm run typecheck
npm run lint
npm run test:check
npm run test:unit
npm run test:int
npm run build
