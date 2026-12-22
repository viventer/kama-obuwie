# F10 build progress

Kept by the coordinator on `feature/F10-wiadomosci-allegro`. Removed when the feature is merged to `main`. A new thread starts here.

## Order of the owner and the orchestrator (2026-12-19)

- Build according to [implementation.md](implementation.md), variant B. No push, PR, deploy, merge to `main`, production access or contact with real buyers.
- Waves 0–1 without `devbucket up`. Sandbox checks go through scripts with a leased token (`scripts/test/allegro-token-lease.ts --target emulator`). Ask the orchestrator (thread `aac1dbe1-c378-43d6-9fb7-13f4588d7992`) for a stack before the first `up`.
- No paid AI calls on dev; the limit of 1 USD in the plan does not apply. Only made-up conversations may reach the dev model. If Zero Data Retention does not work on the free model, do not work around it: the owner decides.
- `TEST_SLOT` 12–15, heavy commands under `flock /tmp/kama-heavy.lock` with at least 6 GB of available memory.
- Do not change `returns`, `bundles` or `checkout`: F8, F6 and the cart fix run in parallel. „Zwróć wpłatę” uses the address of the refund form; the integration with `returns/server/service` is closed after F8 is merged.
- New documents and code in English, panel copy in Polish. The repository is public: no logins, buyer data or real conversations.

## Start conditions

| # | State |
|---|---|
| 1, 2 | met: F9, F0 and F12 are in `main` (`90e50c6d`) |
| 3 | met 2026-12-19: full `npm run check` green on `90e50c6d` |
| 4 | met 2026-12-19: the AL1 sandbox token has `allegro:api:messaging` and `allegro:api:disputes`; `GET /messaging/threads` and `GET /sale/issues` answered 200. Both lists are empty |
| 5 | not needed to start (no paid calls) |

## Parts

| Part | Model | `TEST_SLOT` | Branch | State |
|---|---|---|---|---|
| A1 foundations | Opus 5.5 | 13 | `feature/F10-foundation` | merged 2026-12-21 (`05e01aa3`), contract reviewed by R1 |
| S1 server | Opus 5.5 | 12 | `feature/F10-server` | merged 2026-12-22 (`e0f352fe`) |
| AI1 proposals | Sonnet 5.5 | 13 | `feature/F10-proposals` | merged 2026-12-22 (`30b7b30b`) |
| U1 page | Sonnet 5.5 | 14 | `feature/F10-page` | merged 2026-12-22 (`463d4bc9`) |
| P1 settings, indicator | Sonnet 5.5 | 15 | `feature/F10-settings` | merged 2026-12-22 (`0e81e289`) |

## Waiting for the owner

- **Reply texts**: draft and decisions in [reply-texts.md](reply-texts.md). The owner adds the messaging and disputes scopes to the production Allegro app, reconnects AL1 and says so; then the agreed read of production conversations.
- **Test buyer on the sandbox**: the owner has an account and agreed that the agent buys and opens the cases, but Allegro blocks automated browsers (checked 2026-12-19, do not work around it). The owner has to do it by hand in their own browser. Steps after A1 reports. 12 active sandbox offers exist, one with 3 pieces.

## Wave 2 (2026-12-22)

Merged in the order S1, AI1, P1, U1 without conflicts; typecheck, lint, 417 unit tests green. R1 (server and AI) and R2 (screen) review the merged branch. Owner: first sync reads 14 days back; Docker may be started by agents when it is off.

Integration gaps found at the merge, for one fix round with the review findings:
- The page does not call `useBackgroundActions().refresh({ now: true })` after actions, so the indicator lags.
- `threadRefOf` lives in `components/page/href.ts`; move it next to the encoder in `proposalKeys.ts`.
- `ReplyVariantView` has no `claim`, so the template editor cannot show which choices of the claim window a variant serves.
- The address of an own-way return comes from the company facts through the model. Code should put in the shop's return address from `src/lib/constants.ts`.
- The page guesses an unknown outcome of a sending from the error text; S1 and U1 need one signal from the contract.
- `ClaimRefund` has no status for cash on delivery (shows UNKNOWN).
- E2E runs on the preview page with fake actions, not on a real thread: no Allegro fake in E2E. The real flow is checked by V1 on the sandbox.
- AI1 changed one assertion in `tests/int/ai/rules.test.ts` (the `replies` area now has tasks); accepted.
- The dev preview pages import `fixtures.ts`, like `dev/drafts`; kept, they give `notFound` on production.
- Two people editing one variant: the last save wins (may happen, rare at this scale); accepted without a lock unless the owner says otherwise.
- Outside F10: the shop's delivery date does not treat 24 December as a holiday (S1 finding), to record in `docs/tasks`.
- tech-notes §7 is out of date after the decisions of 2026-12-21 and 2026-12-22.

Reviews of 2026-12-22: R2 (screen) found two blockers (the text of an old variant can be sent after „Zmień wariant”; the claim window suggests an amount in a return request), R1 (server and AI) none, four medium points. Fix round: F1 server (Opus, `feature/F10-fix-server`) and F2 screen (Sonnet, `feature/F10-fix-screen`). Accepted without change: a reply without a template may mention an amount from the order (prompt and the person guard it).

Orchestrator 2026-12-22: `devbucket up` allowed after the fix round without asking (at most two worktree stacks next to `main`, E2E in one stack at a time, no `--force`, stop the stack after the trial); `main` with production 13621bb1 merged before the trial.

Fix round merged 2026-12-22 (screen e37efe7c, server 4196c7c3, merge c0f71ff4 with the cash-on-delivery refund step on the screen); full `npm run check` green (unit 418, int 372, build). Open from it: whether a message with a return method sets `returnRequired` in Allegro (the guard against a second message relies on it) — check on the sandbox claim in V1.

V1 (check in the app) 2026-12-22 on the worktree stack: E2E 9/9 (F10 1/1), sync against the sandbox 200 with 0 threads (the sandbox has no cases yet), a forced failure shows in the background actions and clears after a good run, templates K15 and urgent claims K13 pass; layouts at 1280/1440 px in both themes match mockup D on the preview page. Fixed after it: threads gone from Allegro (404) no longer fail every later run; focus after a failed „Dokończ”, after a refused or failed send in the claim window. Kept: `/admin-panel/customer-service` without a tab is 404 (the menu links `/messages`). Not checked, waits for sandbox cases made by the owner: reply with an attachment, return request (free return and our label), acceptance, end request, whether a return request sets `returnRequired`, focus after „Zmień wariant”, after sending in the claim window and after a good „Dokończ”, one run of the free model on a made-up conversation. Stack stopped after V1.

## To close before the acceptance

- „Zwróć wpłatę”: fill in the amount in the refund form after F8 is merged.
- `claimProgress.returnMethod` may be null (owner, 2026-12-22): made by S1 in `schemas.ts`.
- Try with a real sandbox claim: does an acceptance without a return (message, then decision) show the buyer two similar texts?
- Final reply texts after the read of production conversations: `seed-templates.ts` and the initial `tone`.
