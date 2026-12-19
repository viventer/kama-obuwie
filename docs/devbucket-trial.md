# DevBucket trial

Trial of the DevBucket CLI as a replacement for `scripts/dev-stack.sh`. This file goes away with the switch (stage 3).

## State (2026-12-19)

- Part 1 (2026-12-17, `local` address mode) passed: e2e 8/8 on the stack's own database, QStash, `rename`, `down`/`up`, `destroy` without leftovers.
- Part 2 (2026-12-19, public address) is finished. Two things lack evidence: the phone and Google sign-in after `rename`.
- The stack `dvb-kama-obuwie-6g4n` is stopped, not destroyed. Its volumes, the database `e2e-dvb-kama-obuwie-6g4n` and the Firebase entry `proba2-dev.kama-obuwie.pl` still exist. `destroy` needs the owner's consent to the list it shows.

## Part 2 results

| # | Check | Result |
|---|---|---|
| 1 | `setup`, `up`, `doctor` | Passed. `up` took 348 s, of which 311 s was the database and indexes. Firebase "Authorized domains" gained only the trial's address. `doctor` gave two known warnings: the old proxy on port 80 and extra Compose files in the repo |
| 2 | e2e | 8/8 |
| 3 | Access without login | Passed. `/`, login, the Allegro callback and `/api/p24/register` redirect to Access. `POST /api/p24/status` with junk gives 400 from the app. The production shop opens without login |
| 4 | Google sign-in on a computer | Passed on the first address. A new account got `UNVERIFIED` and could not enter the panel; after `VERIFIED` was set in the trial database it could |
| 5 | Phone on mobile data | Not checked, skipped by the owner |
| 6 | Payment in the Przelewy24 sandbox | Passed. `POST /api/p24/status 200` through the public address, transaction saved in the order |
| 7 | `rename --name proba2` | Passed for the address: 21 s, the Firebase entry swapped and the others unchanged, same database, the webhook gives 400 on the new address and 404 on the old one. Google sign-in on the new address: the owner reported everything checked, but the app log has no `POST /api/auth/login` there |
| 8 | Allegro callback without parameters | Passed. 400 from the app through the public address. The full connection waits for stage 3 |
| 9 | `down` | Passed. 3 s, no containers or network left, volumes kept |

The refusal of the `destroy` hook to delete a foreign database is covered by `tests/unit/scripts/devbucketDatabase.test.ts`. It was not tried on a real foreign database.

## Open: memory limit

During e2e the `app` container peaked at 4088 MiB and hit its 4 GiB limit 889 times, without an OOM kill. The Next process alone reached 3.6 GB. In part 1 the peak was 2195 MiB; the cause of the growth is not known. After `rename`, without e2e, the peak was 1924 MiB. Proposal: limit 5g and `typicalMemory` 4g. Not changed, waits for a decision.

## Stage 3: full Allegro connection

Allegro has only `https://main-dev.kama-obuwie.pl/api/auth/allegro/callback?account=AL1` registered. Only the main checkout gets the name `main`, and it has no `devbucket.json` until this branch reaches `main`. After the merge, in the main checkout: `devbucket setup`, `up`, sign in, "Połącz Allegro". Correct result: return to `/admin-panel` and fetching offers works.

- **The sandbox token is shared.** The main checkout uses the `(default)` database, so a successful connection overwrites `allegroAuthData/tokens` for every stack on it. It is not known whether Allegro then revokes the old token. Do it when nobody is testing Allegro.
- **`.env.local` of the main checkout is overwritten.** DevBucket keeps a copy in `.devbucket/backup/`. `.env.dev` and `.env.tunnel` stay.
- **Do not mix the tools.** Stop the old stack of the main checkout before `setup`, and do not run `scripts/dev-stack.sh` there afterwards: it replaces `COMPOSE_PROJECT_NAME` in DevBucket's block too.
- Until then `main-dev` does not answer. If the sandbox token expires, it cannot be reconnected.

## Known risks

- "Authorized domains" is read and written as a whole, without a lock. Two `up` or `rename` runs at the same moment can lose an entry. Fix: run `up` again.
- `rename` removes the old address from Firebase before the containers start. If something fails later, the stack returns to the old address without Google sign-in until the next `up`.
- Way back: point the `*` DNS record at the old tunnel again. The old script, proxy and tunnel were not touched by the trial.
