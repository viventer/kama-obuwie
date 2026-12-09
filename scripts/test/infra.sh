#!/usr/bin/env bash
# Machine-wide test infrastructure (Firestore/Auth/Storage emulators, Redis, SRH).
# One Compose project (kama-test-infra) shared by every worktree; see
# docs/refactor/stage-1-test-infra.md §4.3.   Usage: infra.sh ensure|stop|status|rebuild
set -euo pipefail
cd "$(dirname "$0")/../.."

project=kama-test-infra
compose_file=tests/infra/compose.yaml
state_dir="${TEST_INFRA_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/kama-test-infra}"
mkdir -p "$state_dir"
export TEST_INFRA_STATE_DIR="$state_dir"
TEST_INFRA_REV="$(cat firebase.json tests/infra/emulator.Dockerfile | sha256sum | cut -c1-12)"
export TEST_INFRA_REV
dc() { docker compose -p "$project" -f "$compose_file" "$@"; }

# 0 when every service runs healthy with the current emulator image revision.
is_ready() {
  local svc cid
  for svc in emulators redis srh; do
    cid="$(dc ps -q "$svc" 2>/dev/null)" || return 1
    [ -n "$cid" ] || return 1
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$cid")" = healthy ] || return 1
  done
  [ "$(docker inspect -f '{{.Config.Image}}' "$(dc ps -q emulators)")" = "kama-test-emulators:$TEST_INFRA_REV" ]
}

ensure() {
  # Several runs (different worktrees) may call ensure at once.
  exec 9>"$state_dir/ensure.lock"
  flock 9
  # Token file lives outside any worktree, so a deleted worktree cannot break the mount.
  node tests/infra/srh-tokens.gen.ts > "$state_dir/srh-tokens.json.tmp"
  if [ ! -f "$state_dir/srh-tokens.json" ] || ! cmp -s "$state_dir/srh-tokens.json.tmp" "$state_dir/srh-tokens.json"; then
    mv "$state_dir/srh-tokens.json.tmp" "$state_dir/srh-tokens.json"
    dc rm -sf srh >/dev/null 2>&1 || true   # recreate with the new tokens
  else
    rm -f "$state_dir/srh-tokens.json.tmp"
  fi
  if is_ready; then return 0; fi
  echo "infra: starting $project (first start builds the emulator image)" >&2
  dc up -d --build --wait --wait-timeout 300
}

case "${1:-}" in
  ensure) ensure ;;
  rebuild) dc build --no-cache emulators && ensure ;;
  stop) dc down ;;
  status)
    dc ps
    is_ready && echo "infra: ready (rev $TEST_INFRA_REV)" || { echo "infra: not ready"; exit 1; } ;;
  *) echo "usage: $0 ensure|stop|status|rebuild" >&2; exit 2 ;;
esac
