# Dev environments for threads

Every T3 Code thread works in its own worktree (`~/.t3/worktrees/kama-obuwie/...`) and can run its own Docker stack at `https://<name>-dev.kama-obuwie.pl`. The stacks are run by the `devbucket` command, configured in `devbucket.json` and `compose.devbucket.yaml`. Agents use the devbucket skill (`~/.claude/skills/devbucket/SKILL.md`).

```text
https://<name>-dev.kama-obuwie.pl
  → Cloudflare (DNS, TLS, Access)
  → DevBucket tunnel and proxy  → app of this worktree
```

| Part | Where | Shared or separate |
|---|---|---|
| Next.js dev | container `app` | separate |
| Redis (Upstash-compatible API) | `redis` + `redis-http` | separate |
| QStash | `qstash dev` | separate |
| Firestore | Firebase dev project | worktree: own database `e2e-<stackId>`; main checkout: shared `(default)` |
| Auth, Storage | Firebase dev project | shared |
| Allegro (AL1 only), Przelewy24, InPost | sandboxes | shared |

## Daily work

| Command | What it does |
|---|---|
| `devbucket setup` | Runs when a worktree is created: `.env`, `.env.local`, `npm ci`. No Docker |
| `devbucket up` | Creates the database with indexes, allows the address in Firebase Auth, builds and starts the stack. The first run takes about 6 minutes, 5 of them for the database; later ones about 20 s |
| `devbucket status` | State, address, ports, merged or not |
| `devbucket down` | Stops the stack, data stays |
| `devbucket rename` | New address after a branch rename, same data |
| `devbucket destroy` | After confirmation deletes the stack, its volumes, its database (with its Storage files and e2e user) and its Firebase Auth address. The worktree and branch stay |
| `devbucket finish` | After a merge and confirmation: `destroy`, then the worktree and the local branch |
| `devbucket prune` | Lists merged and abandoned stacks to delete, deletes after confirmation |
| `devbucket doctor` | Checks the machine and the configuration |

- The name comes from the branch without `t3/`, `feature/`, `fix/`, `chore/` or `docs/`. T3 renames the branch after the first message, so run `up` after it.
- Without the tunnel: `http://localhost:<DEVBUCKET_PORT_WEB>` (port in `.env`). Google sign-in works only on the public address.
- `setup` and `up` overwrite `.env.local` from `.env.dev` of the main checkout. Make lasting changes in `.env.dev`. A new key that could point at production needs a guard rule in `devbucket.json`.
- `CUTOUT_SERVICE_URL` in `.env.dev` is the background removal service of the dev project, shared by all stacks. Without it photos are ready at once as raw ones. The first photo after a break takes about a minute.
- The local QStash calls workers over the Docker network (`INTERNAL_BASE_URL=http://app:3000`). The Allegro order sync schedule is not created; start a sync by hand from the panel. QStash port: `devbucket status`.

## First entry to the panel on a worktree's own database

The database starts empty, so two things are missing:

1. **Allegro token.** The panel does not open without it. On Node 22: `TEST_SLOT=<0..15> node --import tsx scripts/test/allegro-token-lease.ts --target firestore --database <FIRESTORE_DATABASE_ID from .env.local>`. It copies only the access token, valid for a few hours.
2. **Role.** The first Google sign-in creates `users/{uid}` with the role `UNVERIFIED`. Set `role` to `VERIFIED` in that database only. An E2E run clears the database, so this has to be repeated after it.

## Main checkout and the Allegro connection

The main checkout gets the name `main` (`https://main-dev.kama-obuwie.pl`) and the shared `(default)` database. Allegro has only `https://main-dev.kama-obuwie.pl/api/auth/allegro/callback?account=AL1` registered, so AL1 can be connected only there ("Połącz Allegro").

- A connection overwrites `allegroAuthData/tokens` in `(default)`, the source of every leased token. It is not known whether Allegro then revokes the old token, so do it when nobody is testing Allegro.
- Never run E2E on this stack: the tests clear the database (they refuse `(default)`).
- Do not run `scripts/dev-stack.sh` in the main checkout: it replaces `COMPOSE_PROJECT_NAME` in DevBucket's block of `.env`.

## Memory

The `app` container has a 5 GB limit and DevBucket counts 3 GB per stack before `up`. Docker Desktop has about 12 GB. At most two worktree stacks at once next to `main` (owner, 2026-12-19), and E2E in only one of them at a time: an idle stack takes about 2.3 GB, under E2E up to about 4 GB. Three stacks at once have not been measured yet. Branches created before this change still count 4 GB until they merge `main`. With three stacks running, do not start other programs that need a lot of memory: the computer has no swap.

## Known risks

- Firebase "Authorized domains" is read and written as a whole, without a lock. Two `up` or `rename` runs at the same moment can lose an entry: Google sign-in then fails with `auth/unauthorized-domain`. Fix: `devbucket up` again.
- `rename` removes the old address from Firebase before the containers start. If something fails later, the stack returns to the old address without Google sign-in until the next `up`.
- The environments work only while this machine is on.

## Machine setup (once)

1. **Sandbox keys.** Copy `.env.dev.example` to `.env.dev` in the main checkout (ignored by git) and fill it in. Only the Firebase dev project and sandboxes. With `DEV_STACK=1` the server refuses to start on production settings (`src/lib/devStackGuard.ts`), and the guard rules in `devbucket.json` stop `up` earlier.
2. **DevBucket** with its own Cloudflare tunnel, see its README (`~/devbucket/README.md`).
3. **Cloudflare** for `kama-obuwie.pl`:
   - Access application for `*-dev.kama-obuwie.pl` with an Allow policy, and a second one with Bypass only for the path `/api/p24/status` (Przelewy24 webhook). Not `*.kama-obuwie.pl`, which would cover the shop too,
   - the `*` DNS record points at the DevBucket tunnel since 2026-12-19. Explicit records win over it. Way back: point it at the old tunnel.
4. **Service account of the dev project** needs the role "Firebase Authentication Admin", because the hook edits "Authorized domains".
5. **T3 Code**: import `t3.json` again after every change of it: Settings → Projects → kama-obuwie → Actions → Import scripts.

## Old script

`scripts/dev-stack.sh`, `compose.yaml`, `dev/proxy` and `dev/tunnel` are only for worktrees created before the switch (2026-12-19) and go away once those are cleaned up. Their stacks have no public address, only `http://localhost:<APP_PORT>`. `scripts/dev-stack/own-db.ts` and `authorized-domains.ts` stay: the DevBucket hooks use them.
