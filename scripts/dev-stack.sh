#!/usr/bin/env bash
# Runs a separate Docker Compose stack for the current git worktree.
# Only for worktrees created before the switch to DevBucket (docs/dev-stack.md); goes away once they are cleaned up.
#
#   scripts/dev-stack.sh setup [--shared-db]           pick a port slot, write .env and .env.local, npm ci (no Docker)
#   scripts/dev-stack.sh up [--own-db [id]|--shared-db]  setup, start proxy and tunnel, start the stack, authorize the domain
#   scripts/dev-stack.sh down                          stop this worktree's stack (volumes stay)
#   scripts/dev-stack.sh destroy [--own-db [id]]       stop it, delete its volumes and remove the domain from Firebase Auth
#   scripts/dev-stack.sh allegro-token                 lease an Allegro access token into FIRESTORE_DATABASE_ID
#   scripts/dev-stack.sh info                          print the URL, ports and database
#   scripts/dev-stack.sh prune                         remove stacks whose worktree no longer exists, list unused e2e-* databases
#
# --own-db uses a named Firestore database (default id: e2e-<slug>, or the id
# already in .env.local). ensure refuses anything but the dev project and ^e2e-.
# An e2e-* id already in .env.local is kept by every setup/up. --shared-db drops it
# and returns the stack to the shared (default) database; the e2e-* database is not deleted.
# allegro-token writes only the access token. The slot is TEST_SLOT, else DEV_SLOT from .env (0..15).
#
# The app is served at https://<slug>-dev.kama-obuwie.pl: Cloudflare Tunnel
# (dev/tunnel) -> shared Traefik (dev/proxy) -> this stack's app container.
# The slug comes from the branch name without its t3/, feature/, fix/ or chore/ prefix.
# Sandbox keys come from .env.dev in the main checkout (see .env.dev.example).
# Data lives in the shared Firebase dev project; Redis and QStash are local to the stack.
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"

common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"
main_root="$(dirname "$common_dir")"
# Secrets live in the main checkout (ignored by git), so they can be edited in T3
# Code and every worktree reads the same copy.
dev_env_file="${KAMA_DEV_ENV_FILE:-$main_root/.env.dev}"
tunnel_env_file="${KAMA_TUNNEL_ENV_FILE:-$main_root/.env.tunnel}"
export TUNNEL_ENV_FILE="$tunnel_env_file"
domain_suffix="-dev.kama-obuwie.pl"
compose_prefix="kama-obuwie-"
port_base=21000

if [ "$root" = "$main_root" ]; then is_main=1; else is_main=0; fi

slugify() {
  printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9-]+/-/g; s/-+/-/g; s/^-+//; s/-+$//'
}

# Reads KEY from an env file. Prints nothing when the file or key is missing.
env_get() {
  [ -f "$1" ] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1
}

# Sets KEY=VALUE in an env file, replacing the line or appending it.
env_set() {
  local file="$1" key="$2" value="$3"
  touch "$file"
  if grep -q "^$key=" "$file"; then
    local escaped
    escaped="$(printf '%s' "$value" | sed 's/[&|\\]/\\&/g')"
    sed -i "s|^$key=.*|$key=$escaped|" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >>"$file"
  fi
}

worktree_paths() {
  git worktree list --porcelain | sed -n 's/^worktree //p'
}

# DNS label <slug>-dev is at most 63 characters, so the slug is at most 59.
compute_slug() {
  local branch name slug
  branch="$(git symbolic-ref --quiet --short HEAD || true)"
  if [ -z "$branch" ]; then
    name="$(basename "$root")"
  elif [ "$is_main" = 1 ] && [ "$branch" = "main" ]; then
    name="main"
  else
    name="${branch#t3/}"
    name="${name#feature/}"
    name="${name#fix/}"
    name="${name#chore/}"
  fi
  slug="$(slugify "$name")"
  slug="${slug:0:59}"
  slug="${slug%-}"

  # Another worktree may already use this slug (t3/x and feature/x both give x).
  local path other
  while read -r path; do
    [ "$path" = "$root" ] && continue
    other="$(env_get "$path/.env" DEV_SLUG)"
    if [ "$other" = "$slug" ]; then
      local hash
      hash="$(printf '%s' "$branch$root" | sha1sum | cut -c1-6)"
      slug="${slug:0:52}"
      slug="${slug%-}-$hash"
      break
    fi
  done < <(worktree_paths)
  echo "$slug"
}

port_in_use() {
  ss -ltnH "sport = :$1" 2>/dev/null | grep -q .
}

slot_ports_free() {
  local base=$((port_base + $1 * 10)) offset
  for offset in 0 1; do
    if port_in_use $((base + offset)); then return 1; fi
  done
}

# Slot 0 is the main checkout. Other worktrees get the lowest slot no other worktree uses.
pick_slot() {
  local existing
  existing="$(env_get .env DEV_SLOT)"
  if [ -n "$existing" ]; then
    echo "$existing"
    return
  fi
  if [ "$is_main" = 1 ]; then
    echo 0
    return
  fi
  local used=" " path slot
  while read -r path; do
    slot="$(env_get "$path/.env" DEV_SLOT)"
    [ -n "$slot" ] && used="$used$slot "
  done < <(worktree_paths)
  for slot in $(seq 1 99); do
    case "$used" in *" $slot "*) continue ;; esac
    if slot_ports_free "$slot"; then
      echo "$slot"
      return
    fi
  done
  echo "No free port slot left" >&2
  exit 1
}

require_dev_env() {
  if [ ! -f "$dev_env_file" ]; then
    echo "Missing $dev_env_file. Copy .env.dev.example there and fill in the sandbox keys." >&2
    exit 1
  fi
}

# Writes .env (Compose variables) and .env.local (app variables).
write_env() {
  local slot slug host compose_project
  slot="$(pick_slot)"
  slug="$(compute_slug)"
  host="$slug$domain_suffix"
  compose_project="$compose_prefix$slug"

  # A renamed branch gets a new hostname. Stop the stack under the old project name
  # first, so its containers do not keep the ports.
  local old_project
  old_project="$(env_get .env COMPOSE_PROJECT_NAME)"
  if [ -n "$old_project" ] && [ "$old_project" != "$compose_project" ] && command -v docker >/dev/null; then
    docker compose -p "$old_project" down >/dev/null 2>&1 || true
  fi

  env_set .env DEV_SLOT "$slot"
  env_set .env DEV_SLUG "$slug"
  env_set .env DEV_HOST "$host"
  env_set .env COMPOSE_PROJECT_NAME "$compose_project"
  env_set .env APP_PORT $((port_base + slot * 10))
  env_set .env QSTASH_PORT $((port_base + slot * 10 + 1))

  # Sandbox keys are copied on every run, so changes in .env.dev reach every worktree.
  # An own e2e-* database id survives the copy. The new file is built aside and moved
  # into place, so an aborted run never leaves the shared database behind.
  local kept_id="" next=".env.local.next"
  if [ "$shared_db_flag" = 0 ]; then kept_id="$(env_get .env.local FIRESTORE_DATABASE_ID)"; fi
  cp "$dev_env_file" "$next"
  env_set "$next" NEXT_PUBLIC_BASE_URL "https://$host"
  # B22: an older .env.dev still has the service account email under its old name.
  if [ -z "$(env_get "$next" FIREBASE_CLIENT_EMAIL)" ] && [ -n "$(env_get "$next" NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL)" ]; then
    env_set "$next" FIREBASE_CLIENT_EMAIL "$(env_get "$next" NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL)"
  fi
  if [[ "$kept_id" =~ ^e2e-[a-z0-9-]+$ ]]; then env_set "$next" FIRESTORE_DATABASE_ID "$kept_id"; fi
  mv "$next" .env.local
}

# Prints which Firestore database this worktree uses.
database_note() {
  local id
  id="$(env_get .env.local FIRESTORE_DATABASE_ID)"
  if [[ "$id" =~ ^e2e-[a-z0-9-]+$ ]]; then
    echo "Database: $id (own). Back to the shared one: scripts/dev-stack.sh up --shared-db"
  else
    echo "Database: ${id:-(default)} (shared with every stack)"
  fi
}

setup() {
  require_dev_env
  write_env
  database_note
  if [ ! -x node_modules/.bin/next ]; then
    # Host-side node_modules lets agents run tsc and lint without Docker.
    npm ci --no-audit --no-fund
  fi
}

# Node 22 in Docker: firebase-admin's JWT dependency does not load on the host's newer Node.
authorized_domains() {
  docker run --rm -v "$root:/app" -w /app node:22-bookworm-slim \
    node --env-file=.env.local --import tsx scripts/dev-stack/authorized-domains.ts "$@"
}

# Host Node 22. allegro-token must reach local Redis and .env.dev outside this worktree.
run_node22() {
  local node_bin=""
  if command -v node >/dev/null 2>&1; then
    case "$(node -v 2>/dev/null || true)" in
      v22.*) node_bin="$(command -v node)" ;;
    esac
  fi
  if [ -z "$node_bin" ] && [ -x "$HOME/.nvm/versions/node/v22.23.5/bin/node" ]; then
    node_bin="$HOME/.nvm/versions/node/v22.23.5/bin/node"
  fi
  if [ -z "$node_bin" ]; then
    echo "Node 22 is required (firebase-admin). Found: $(node -v 2>/dev/null || echo none)." >&2
    exit 1
  fi
  "$node_bin" "$@"
}

own_db() {
  run_node22 --env-file=.env.local --import tsx scripts/dev-stack/own-db.ts "$@"
}

# Keeps an explicit id, then an existing e2e- id (kept by setup), then e2e-<slug>.
resolve_own_database_id() {
  local current
  current="$(env_get .env.local FIRESTORE_DATABASE_ID)"
  if [ -n "$database_id" ]; then
    printf '%s' "$database_id"
  elif [[ "$current" =~ ^e2e-[a-z0-9-]+$ ]]; then
    printf '%s' "$current"
  else
    printf 'e2e-%s' "$(env_get .env DEV_SLUG)"
  fi
}

info() {
  cat <<EOF
Worktree:        $root
Compose project: $(env_get .env COMPOSE_PROJECT_NAME)
App:             https://$(env_get .env DEV_HOST)  (direct: http://localhost:$(env_get .env APP_PORT))
QStash:          http://localhost:$(env_get .env QSTASH_PORT)
Firestore:       $(env_get .env.local NEXT_PUBLIC_FIREBASE_PROJECT_ID) / $(env_get .env.local FIRESTORE_DATABASE_ID)
EOF
}

up() {
  setup
  if [ "$own_db_flag" = 1 ]; then
    database_id="$(resolve_own_database_id)"
    if [[ ! "$database_id" =~ ^e2e-[a-z0-9-]+$ ]]; then
      echo "Refusing database id ${database_id} (must match ^e2e-). (default) was not changed." >&2
      exit 1
    fi
    own_db ensure "$database_id"
    own_db apply-indexes "$database_id"
    env_set .env.local FIRESTORE_DATABASE_ID "$database_id"
    database_note
  fi
  if [ ! -f "$tunnel_env_file" ]; then
    echo "Missing $tunnel_env_file with TUNNEL_TOKEN=<Cloudflare tunnel token>." >&2
    exit 1
  fi
  docker compose -f "$root/dev/proxy/compose.yaml" up -d
  docker compose -f "$root/dev/tunnel/compose.yaml" up -d
  authorized_domains add "$(env_get .env DEV_HOST)"
  docker compose up -d --build --wait
  info
}

destroy() {
  if [ "$is_main" = 1 ]; then
    echo "Refusing to delete the main checkout's stack. Use: scripts/dev-stack.sh down" >&2
    exit 1
  fi
  docker compose down --volumes --remove-orphans
  local host
  host="$(env_get .env DEV_HOST)"
  if [ -n "$host" ] && [ -f .env.local ]; then
    authorized_domains remove "$host" || echo "Could not remove $host from Firebase Auth" >&2
  fi
  if [ "$own_db_flag" = 1 ]; then
    if [ -z "$database_id" ]; then
      database_id="$(env_get .env.local FIRESTORE_DATABASE_ID)"
    fi
    if [[ ! "$database_id" =~ ^e2e-[a-z0-9-]+$ ]]; then
      echo "destroy --own-db needs an ^e2e- database id. (default) was not changed." >&2
      exit 1
    fi
    own_db delete "$database_id"
  fi
}

allegro_token() {
  local database slot="${TEST_SLOT:-$(env_get .env DEV_SLOT)}"
  if [[ ! "$slot" =~ ^[0-9]+$ ]] || [ "$slot" -gt 15 ]; then
    echo "allegro-token needs a slot 0..15 (TEST_SLOT or DEV_SLOT in .env), got '${slot:-none}'." >&2
    exit 1
  fi
  export TEST_SLOT="$slot"
  database="$(env_get .env.local FIRESTORE_DATABASE_ID)"
  if [[ ! "$database" =~ ^e2e-[a-z0-9-]+$ ]]; then
    echo "allegro-token needs FIRESTORE_DATABASE_ID matching ^e2e- in .env.local." >&2
    exit 1
  fi
  run_node22 --import tsx scripts/test/allegro-token-lease.ts --target firestore --database "$database"
}

# Removes stacks whose worktree directory is gone, with their volumes and domains.
prune() {
  local project dir host
  while read -r project; do
    [ -z "$project" ] && continue
    dir="$(docker ps -a --filter "label=com.docker.compose.project=$project" \
      --format '{{.Label "com.docker.compose.project.working_dir"}}' | head -n 1)"
    if [ -n "$dir" ] && [ -d "$dir" ]; then continue; fi
    host="$(docker ps -a --filter "label=com.docker.compose.project=$project" \
      --filter "label=dev.host" --format '{{.Label "dev.host"}}' | head -n 1)"
    echo "Removing $project (worktree ${dir:-unknown} no longer exists)"
    docker compose -p "$project" down --volumes --remove-orphans
    if [ -n "$host" ]; then
      authorized_domains remove "$host" || echo "Could not remove $host from Firebase Auth" >&2
    fi
  done < <(docker ps -a --filter "label=com.docker.compose.project" \
    --format '{{.Label "com.docker.compose.project"}}' | sort -u | grep "^$compose_prefix" || true)
}

# Lists e2e-* databases that no worktree uses. Never deletes. A failure only warns.
list_unused_databases() {
  local listed path used="" id found=0
  if ! listed="$(own_db list 2>/dev/null)"; then
    echo "Warning: could not list e2e-* databases (no network or credentials). Skipped." >&2
    return 0
  fi
  while read -r path; do
    used="$used $(env_get "$path/.env.local" FIRESTORE_DATABASE_ID)"
  done < <(worktree_paths)
  while read -r id; do
    [ -z "$id" ] && continue
    case " $used " in *" $id "*) continue ;; esac
    if [ "$found" = 0 ]; then echo "e2e-* databases no worktree uses (not deleted):"; found=1; fi
    echo "  $id    delete: own-db.ts delete $id"
  done <<<"$listed"
  if [ "$found" = 0 ]; then echo "No unused e2e-* databases."; fi
}

command="${1:-up}"
if [ $# -gt 0 ]; then shift; fi
own_db_flag=0
shared_db_flag=0
database_id=""
while [ $# -gt 0 ]; do
  case "$1" in
    --own-db)
      own_db_flag=1
      shift
      if [ $# -gt 0 ] && [ "${1#--}" = "$1" ]; then
        database_id="$1"
        shift
      fi
      ;;
    --shared-db)
      shared_db_flag=1
      shift
      ;;
    *)
      echo "Unknown argument: $1" >&2
      echo "Usage: $0 [setup [--shared-db]|up [--own-db [id]|--shared-db]|down|destroy [--own-db [id]]|allegro-token|info|prune]" >&2
      exit 2
      ;;
  esac
done

if [ "$shared_db_flag" = 1 ]; then
  [ "$own_db_flag" = 0 ] || { echo "--own-db and --shared-db exclude each other" >&2; exit 2; }
  case "$command" in setup | up) ;; *) echo "$command does not take --shared-db" >&2; exit 2 ;; esac
fi

case "$command" in
  setup)
    [ "$own_db_flag" = 0 ] || { echo "setup does not take --own-db" >&2; exit 2; }
    setup
    info
    ;;
  up) up ;;
  down)
    [ "$own_db_flag" = 0 ] || { echo "down does not take --own-db" >&2; exit 2; }
    docker compose down
    ;;
  destroy) destroy ;;
  allegro-token)
    [ "$own_db_flag" = 0 ] || { echo "allegro-token does not take --own-db" >&2; exit 2; }
    allegro_token
    ;;
  info)
    [ "$own_db_flag" = 0 ] || { echo "info does not take --own-db" >&2; exit 2; }
    info
    ;;
  prune)
    [ "$own_db_flag" = 0 ] || { echo "prune does not take --own-db" >&2; exit 2; }
    require_dev_env
    [ -f .env.local ] || cp "$dev_env_file" .env.local
    prune
    list_unused_databases
    ;;
  *)
    echo "Usage: $0 [setup [--shared-db]|up [--own-db [id]|--shared-db]|down|destroy [--own-db [id]]|allegro-token|info|prune]" >&2
    exit 2
    ;;
esac
