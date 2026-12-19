# F6 nightly automation: progress

Read this first after a break. Plan: [implementation.md](implementation.md). Coordinator branch: `feature/F6-automat`.

## State (2026-12-19)

| Part | Branch | State |
|---|---|---|
| Wave 0, contracts | `feature/F6-automat` | done |
| S1, server (Opus) | `feature/F6-automat-s1` (`285561b9`) | merged |
| U1, screen (Sonnet) | `feature/F6-automat-u1` (`6974bdcb`) | merged |
| Review (Opus) | `feature/F6-automat` | done: no blockers, 7 should fix, 8 minor; all fixed but one (below) |
| Wave 3, running application | `feature/F6-automat` | done, waits for the owner's acceptance |

Must not be switched on before: the `createdAt` fix is on production, and the production trial with an ALLEGRO bundle is confirmed (implementation.md §2).

## Design agreed in wave 0

- **Snapshot of a run**: the same three Redis shapes as the list of the panel, under `bundles:run:<runId>:check|proposals|candidates` (35 days), so all scripts of `store.ts` are shared. `bundles:run:<runId>:run` holds what the run knew when it was prepared. `check.id === runId`.
- **`lastRun` is a pure function** of that base, the published and deleted marks of the snapshot and the items of F9. It is counted anew after every part, also after a later "Ponów".
- **End of a publishing with failures**: F9 calls `onFinished` only after a full success. After a failure the operation saves what it knows, and the page derives the end from the F9 action when the saved run still says `running`.
- **A panel run writes `lastRun` only** when its publishing starts, when there is nothing to do, or when its check failed. Cancelling leaves the last result.
- **Preview**: has an additional `expired` mark, set by any publishing of bundles. The change of the day is counted when it is read.
- **Skipped models** are only those young enough for the automation (30 days). One model has one reason.
- **`settleItem`** (F9 service) closes one failed or warning item. It is the only change of F9.

## Decided by the coordinator from the spec and the mockup

- "Uruchom teraz" is locked while a check waits for a decision; the confirmation opens with "Zobacz, co się zmieni" (mockup).
- "Ponów" of a part of a run refuses when the model has a correction on the list of the panel (spec: the automation leaves corrected models out).
- A newer failure does not replace an older one that left the model without a bundle, unless it did so too or the bundle exists now (spec: the state after a delete is shown).
- The result shows the time of a run, not the words "night" or "manual": the mockup has none, the spec asks for them. To name at the acceptance.
- A check that "Uruchom teraz" started is repeated once by QStash, a night 3 times. The panel shows "checking" until the last attempt, then the failure.
- A preview is shown once per run and only one person decides about it. Cancelling after the publishing has started is refused.
- A night answers QStash with success only when the watchdog message of its action was accepted: otherwise a QStash failure at night would leave the parts waiting until somebody opens the panel.
- A model with any part in another action is left out whole, because the numbers of its parts can differ between the two lists.
- `removed` counts only what this run deleted, not the bundles that were gone already.
- Not fixed from the review (finding 13): rare and harmless, it closes itself at the next check.

## Checked in the running application (2026-12-19)

- All states and windows of the mockup in both themes at 1280 and 390 px, from the fixtures. No console errors.
- Sandbox, own `[TEST F6]` offers: a night while off does nothing; "Uruchom teraz" with "Anuluj" writes nothing; with "Uruchom" it makes a bundle displayed in the offer; a size ended after the check is left out; a model with all sizes ended fails with its reason, and the next night makes the bundle and closes the problem; a night with nothing new.
- The check took about 250 ms with 23 active offers and 2 bundles. This says little about production.
- Found and fixed: after "Uruchom" the page waited up to a minute for the result.
- Not checked: deleting ALLEGRO bundles (the sandbox has none), the QStash schedule, production scale.
- Left for the acceptance: 11 `[TEST F6]` offers are active on the sandbox (`7782722370`, `371`, `382`, `383`, `384`, `515`, `7782727118`, `119`, `121`, `122`, `123`). End them after it and delete the bundles made from the new models. Two older bundles, `2943b1df-…` and `e0f13500-…`, are not from this work: they come back whenever their ended offers are active again.

## Answers of the owner

None yet.

## Open questions

None.
