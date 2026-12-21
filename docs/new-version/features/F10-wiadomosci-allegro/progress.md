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
| S1 server | Opus 5.5 | 12 | `feature/F10-server` | running since 2026-12-21 |
| AI1 proposals | Sonnet 5.5 | 13 | `feature/F10-proposals` | running since 2026-12-21 |
| U1 page | Sonnet 5.5 | 14 | `feature/F10-page` | running since 2026-12-21 |
| P1 settings, indicator | Sonnet 5.5 | 15 | `feature/F10-settings` | running since 2026-12-21 |

## Waiting for the owner

- **Reply texts**: draft and decisions in [reply-texts.md](reply-texts.md). The owner adds the messaging and disputes scopes to the production Allegro app, reconnects AL1 and says so; then the agreed read of production conversations.
- **Test buyer on the sandbox**: the owner has an account and agreed that the agent buys and opens the cases, but Allegro blocks automated browsers (checked 2026-12-19, do not work around it). The owner has to do it by hand in their own browser. Steps after A1 reports. 12 active sandbox offers exist, one with 3 pieces.

## To close before the acceptance

- „Zwróć wpłatę”: fill in the amount in the refund form after F8 is merged.
- `claimProgress.returnMethod` when the return was requested in Sales Center and the decision goes from the panel: the method is unknown and the field does not take null, so nothing is saved now. Question for the owner.
- Try with a real sandbox claim: does an acceptance without a return (message, then decision) show the buyer two similar texts?
- Final reply texts after the read of production conversations: `seed-templates.ts` and the initial `tone`.
