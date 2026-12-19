# Wave 1: rules for every agent

Removed together with progress.md when F8 is merged to `main`.

**Start.** Work in your own worktree, on a new branch `feature/F8-<part>` made from the commit you got. Check that this file exists. Do the work yourself, start no subagents, do not talk to the owner.

**Read first:** `AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `docs/new-version/AGENTS.md`, the sections of `docs/NOTES.md` about your part, and here: `spec.md` (whole, §12 has the newest decisions), `implementation.md` §5, `progress.md`. Screens also: `mockup-plan.md` §6 (client) or §7 (panel), the mockup with its CSS and JS.

**Contract.** The comment above each operation in `src/modules/returns/server/*.ts` says what it does, guarantees and refuses. When sources differ: spec §12, spec, contract comments, mockup. Edit only the files your part owns in `implementation.md` §5, plus new files beside them. Frozen files stay untouched: when you need a change there, describe it in the report and work around it only if that is clean.

**Code.** No new dependencies, no `any`, no layers or options for later, no client component without a need. Reuse `components/ui` in the store and `components/admin/ui` in the panel (32 px, 2 px corners). New repository text in English, user-facing texts in Polish, taken from the mockup where it has them. Button labels of the form stay "Zgłoś zwrot" and "Potwierdzam zwrot".

**Privacy.** The repository is public: no company data, organization ids, keys or customer data in code, tests, logs, reports and commits. Account numbers never go to logs, history, e-mails or error messages. Never print env values.

**Forbidden.** Production in any form (`kama-obuwie-prod`, production keys), push, PR, merge to `main`, a Docker stack, bulk operations on sandboxes, changing assertions of existing tests or skipping tests to make them pass.

**Tests.** Few, only key behaviour, with the ready stand-ins (`implementation.md` §5). Every acceptance criterion of spec §10 that belongs to your part gets a test, except pure appearance. See each test fail once when you break the code on purpose. Agents without int tests check their code with typecheck, lint and unit tests; the look is checked later in the stack.

**Commands.** Node 22 (`nvm use 22`), `npm ci` or `devbucket setup` (no Docker needed). Run `npm run typecheck` and int tests only as `flock /tmp/kama-heavy.lock <command>`, with at least 6 GB available in `free -m`; run only your own int files, with your `TEST_SLOT`. Do not run `npm run check`, the build or E2E: the coordinator does.

**Ask instead of guessing** when sources contradict each other or something needs a change of flow, of data, of permissions or of money rules: finish the rest and put the question with options and a recommendation in the report.

**Finish** with commits (English, ending with the Co-Authored-By line of your model) and a report: branch and commit, what works, test numbers, which acceptance criteria are covered by which test, small decisions, deviations, changes needed in frozen files, questions, what was not verified.
