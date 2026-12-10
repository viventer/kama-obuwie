#!/usr/bin/env bash
# Playwright against the already running dev-stack. The Allegro lease caches
# through local SRH, so the shared test infra must be up. App data stays in the
# named e2e database, not the emulator.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

if [ ! -S /var/run/docker.sock ] && [ -S "${HOME}/.docker/desktop/docker.sock" ]; then
  export DOCKER_HOST="unix://${HOME}/.docker/desktop/docker.sock"
fi

scripts/test/infra.sh ensure
exec npx playwright test "$@"
