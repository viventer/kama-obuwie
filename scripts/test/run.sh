#!/usr/bin/env bash
# Runs a test layer: Node 22 check, infrastructure, per-worktree lock, then the runner.
#   run.sh int|sandbox [vitest args]     run.sh e2e [playwright args]   (e2e needs this worktree's dev stack running)
#   run.sh exec <command...>             any command under the same guards (used to prove the infra)
# Slot comes from TEST_SLOT, else DEV_SLOT in the worktree .env; with neither the run is refused.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

layer="${1:-}"; [ $# -gt 0 ] && shift
case "$layer" in int|sandbox|e2e|exec) ;; *) echo "usage: $0 int|sandbox|e2e|exec [args]" >&2; exit 2 ;; esac

node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" = 22 ] || { echo "run.sh: Node 22 required, found $(node -v)" >&2; exit 1; }

slot="${TEST_SLOT:-}"
if [ -z "$slot" ] && [ -f .env ]; then slot="$(sed -n 's/^DEV_SLOT=//p' .env | head -1)"; fi
if [ -z "$slot" ]; then
  echo "run.sh: this worktree has no DEV_SLOT in .env and TEST_SLOT is not set. Refusing to run: slot 0 would collide with other worktrees. Set TEST_SLOT=<0..15> explicitly." >&2
  exit 1
fi
[[ "$slot" =~ ^([0-9]|1[0-5])$ ]] || { echo "run.sh: slot must be 0..15, got '$slot'" >&2; exit 1; }
export TEST_SLOT="$slot"

# Docker Desktop keeps its socket in the home directory when the system socket is absent.
if [ ! -S /var/run/docker.sock ] && [ -S "$HOME/.docker/desktop/docker.sock" ]; then
  export DOCKER_HOST="unix://$HOME/.docker/desktop/docker.sock"
fi

scripts/test/infra.sh ensure

# Worker namespaces (Auth project, Redis db) are per slot, and slots are shared across worktrees, so the lock is machine-wide per slot.
lock="${TEST_LOCK_FILE:-${XDG_RUNTIME_DIR:-/tmp}/kama-test-slot-$slot.lock}"
exec 8>"$lock"
flock 8

case "$layer" in
  int) exec npx vitest run --configLoader runner --project int "$@" ;;
  sandbox) exec npx vitest run --configLoader runner --project 'sandbox:*' "$@" ;;
  e2e) exec npx playwright test "$@" ;;
  exec) exec "$@" ;;
esac
