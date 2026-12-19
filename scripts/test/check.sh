#!/usr/bin/env bash
# Local L1 gate: types, lint, unit, integration, build.
# Sandbox and Playwright stay outside this script (they need live sandboxes and a running stack).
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

if [ -z "${TEST_SLOT:-}" ]; then
  echo "check: TEST_SLOT is not set. Set TEST_SLOT=<0..15>, a different one for every agent working in parallel." >&2
  exit 1
fi

npm run typecheck
npm run lint
npm run test:unit
npm run test:int
npm run build
