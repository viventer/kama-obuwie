# F10 wave 1: common brief

For S1, AI1, U1 and P1. Temporary, removed with `progress.md`. Your own scope is in your task and in [implementation.md](implementation.md) §5–§6.

**Read first:** main `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, the matching parts of `docs/NOTES.md`, then here: [progress.md](progress.md), [spec.md](spec.md) (§14 has the newest decisions), [implementation.md](implementation.md) (with the paragraph about F12), [tech-notes.md](tech-notes.md) and [reply-texts.md](reply-texts.md). U1 and P1 also `plan-d.md` and mockup D (`mockup/obsluga-d.html`, `.css`, `.js`).

**What wins:** spec.md for behaviour (the latest row of §14 over older text), mockup D for look, copy and layout, `docs/architecture.md` for code, then the contract in `src/modules/customer-service`. No „Zasady dla AI” page in F10.

**Setup:** rename your branch as in your task. `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<yours>`, then `npm ci --prefer-offline` when `node_modules` is missing.

**Files:** change only your own files. The contract (`schemas.ts`, `types.ts`, `actions.ts`, `fixtures.ts`, `proposalKeys.ts`, `templateFields.ts`, signatures of stubs) belongs to the coordinator. When it is wrong or too small: work around it conservatively, go on, and describe the smallest change in your report. In shared files make the smallest possible edit.

**Never:** change `src/modules/returns`, `bundles` or `checkout`; `devbucket up`; a real AI model; operations on Allegro offers; messages to strangers; production of any kind, also reading (the local gcloud account owns it); push, PR, deploy; `git stash`; subagents; new dependencies (only U1: `react-day-picker` through `npx shadcn add calendar`); changed assertions of existing tests or `skip`; `any`; code for the future; tokens, logins, buyer data or real conversations in the public repository. Conversation texts never reach Firestore, Redis (except `ai:job:*` of F0) or logs.

**Commands:** `typecheck` and int tests through `flock /tmp/kama-heavy.lock <command>`, with at least 6 GB available in `free -m`. The lock is shared with other features, so waits of many minutes are normal. Biome and unit tests without the lock. No full `check`, build or E2E run: the coordinator does it.

**Tests:** few, only for your criteria (§6 of implementation.md). Prove that a new test fails when the behaviour breaks.

**Language:** code, comments, logs, test titles, documents in English; panel copy in Polish, literally from mockup D or F0.

**Doubt:** do not guess about a significant matter (user flow, saved data, money, permissions, cost). Take the most conservative version and report a question with options and a recommendation.

**Finish:** `typecheck`, `lint`, `test:unit` and your int files green, small commits ending with `Co-Authored-By: Claude <model> <noreply@anthropic.com>` for your model, worktree clean. Final answer at most 25 lines: branch and SHA, done, test results, criteria covered, deviations, small decisions, needed contract changes, questions.
