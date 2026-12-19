# F8 progress

State on 2026-12-19. Wave 0 is written, its operations throw "Not implemented". Removed when F8 is merged to `main` (implementation.md §10).

## Blocked by

1. ~~InPost access~~ confirmed on the stage environment on 2026-12-19, see below. The owner knows the price of a return and does not want to ask InPost anything more. Production keys are a separate step before the deployment.
2. ~~DevBucket migration~~ finished, `main` merged into the F8 branch on 2026-12-19. One F8 stack through `devbucket`, never `scripts/dev-stack.sh`.
3. ~~The owner's approval of the start~~ given on 2026-12-19, valid once the migration is finished (spec §12).

## Plan refresh: what differs from implementation.md (2026-12-11)

Variant B and the seven agents stay. Proposed corrections, not yet confirmed by the owner:

- **Base:** merge `main` into the F8 branch before wave 0 (F12 was merged on 2026-12-19).
- **Client form:** `docs/architecture.md` wants route handlers in `src/app/api` for store guests, not server actions. Wave 0 owns them and their entries in `tests/int/auth-matrix/policy.ts`.
- **Status refresh:** the job follows `src/app/api/jobs/promotions-refresh/route.ts`. Extra files: `AUTOMATIC_TASKS` in `src/server/background-actions/system-tasks.ts` and `systemTasks` in `src/modules/background-actions/server/system-tasks.ts`. The schedule needs the Polish time zone.
- **Panel:** controls from `@/components/admin/ui` (32 px, Biome rule), 2 px corners, also where the mockup differs. `src/components/ui/alert.tsx` already exists.
- **Refund data:** an order holds one `refund`, and `getRefundMethod` refuses the next one. Keep each store refund in `returns` and the total in the order.
- **Delivery date:** nothing stores it for shop orders. InPost is asked when the guest opens the order or the link, with a short timeout, and the send date is the fallback (spec §3.2). Not tested.
- **Old bugs from the end of spec §9:** the refund link and matching items by ID are already fixed in code (read, not run). Missing Allegro reason translations (e.g. `TOO_SMALL`) remain.
- **Sales stats:** `reconcileOrderSale` counts an order by its status only, so a partial refund does not lower revenue.

## InPost access (public documentation read on 2026-12-19)

- The [Returns API](https://developers.inpost-group.com/returns) requires an active logistics contract. It does not mention "Szybkie Zwroty", so that service being enabled does not prove access to the API.
- The [authentication page](https://developers.inpost-group.com/authentication) lists the scopes `api:returns:read`, `api:returns:write` and `api:tracking:read`, but not how the portal assigns them. Stage and production keys are separate.
- `organizationId` is a UUID in the [specification](https://developers.inpost-group.com/openapi/returns-v1.json). The [plugin guide](https://developers.inpost-group.com/plugins/woocommerce/connect-your-inpost-account) requires the brand ID from onboarding in Poland, and a wrong one gives HTTP 403 only when a shipment is created. No page says where the portal shows it, or whether the Returns API follows the same rule.
- Price: not published. The owner knows it.
- **Checked with stage keys on 2026-12-19:** login works (Client Credentials Flow, token valid 599 s). Scopes are ticked in the portal, in the details of the application, after it is created. Granted: the three above and `api:account:organization:read`.
- `GET /account/v1/organizations` answers 401 to this login ("Invalid UUID string"): it expects a user login (the specification says "the current user's organizations"). So `organizationId` has to come from the portal. The Account API distinguishes `COMPANY` and `BRAND`, and both have a UUID. The fourth scope can be removed.
- The keys are in `.env.dev` in the main checkout as `INPOST_GLOBAL_*`, with `INPOST_GLOBAL_ORGANIZATION_ID`. The ID labelled "ID organizacji" in the portal is the one that works. A wrong ID gives 403 "No relation: returns_api to organization" already on a read.
- **Two test returns created on stage for one order number:** each got its own ID, tracking number and 10-digit `dropOffCode`, and both can be read. So "Wyślij nowy kod" works as in spec §3.7. Differences from the specification, for Z3:
  - `origin.countryCode` is required for Poland (400 without it), and success is HTTP 200, not 201.
  - The returned `expirationDate` was exactly one hour earlier than the requested one, both in UTC. Save the returned value, as the spec says.
  - Reading a return gives no status, only the same fields as creating it. Status comes from tracking alone.
  - Tracking of a code that was not used yet answers 200 with an empty `parcels` list. That means "no events", not an error.
- **Not verified:** event codes of a real return (`FMD.1001`, `EOL.1001`). Stage has no parcel movement, so the first real return has to be watched. The return address comes from the account settings, so check it in the production portal before the launch.

## Open questions from wave 0

1. Deciding about a parcel that came after the code expired or without any code ("Mam tę paczkę u siebie"): allowed in the contract, the owner is being asked. One list switches it off: `DECISIONS_WITHOUT_LIVE_CODE` in `returns/status.ts`.
2. A stock step that was interrupted says "sprawdź stan ręcznie" (`STOCK_CHECK`) and keeps the return in "Do zrobienia", but no operation closes it after the check. Needs a decision before P2 builds the card.
3. `checkPendingRefunds` in the job is an addition: without it a lost P24 notification leaves a return in "Zwrot wpłaty w toku".
4. Fields of `returns` beyond spec §6: `problem`, `hold`, `rejection`, `refund.lines` and its amounts, `stockRestoreStartedAt`, `stockRestoredLineIds`, `stockFailedLineIds`, `refund.attempts[].result`, `refundEmailSentAt`. `orders.refund.storeRefunds` keeps each refund by return id.

Not verified: the P24 refund API in the sandbox; whether P24 repeats a refund notification; whether InPost tracking knows our outbound parcels made in ShipX (without it the 60 days count from sending); the header with the client's IP address on App Hosting (`x-fah-client-ip`, known only from a third party).

## Task lists

- Solved by F8: B-009 (the refund document is shared, so Allegro documents change too) and only the returns page part of B-034.
- Not solved, do not touch without consent: B-010, U-003, B-004, B-044.

## Legal risk (not legal advice)

Directive (EU) 2023/2673 adds Article 11a to Directive 2011/83/EU, to be applied from 2026-06-19. No confirmation found that a Polish act is in force; the government register was not checked. Doubtful points of the accepted form: the labels "Zgłoś zwrot" and "Potwierdzam zwrot", refusing orders that are not sent yet, and no form without InPost keys (P2). The confirmation mail has to hold the content, date and time of the statement.

Questions for the lawyer:

1. Does the duty already apply to the shop, and since when?
2. Are the two labels above clear enough?
3. Must the form accept a withdrawal before sending or delivery?
4. May it refuse a second submission after the code expired?
5. Must it work without InPost, e.g. for another carrier?
6. Is the delivery cost due when the rest of an order is returned after a partial return?
7. Are the proposed regulations changes and the withdrawal form template correct?

## Decisions of the coordinator

- The job at 12:00, 14:00 and 16:00 reads the result of P24 refunds that have waited over an hour (`checkPendingRefunds`). It only reads and never sends money.
- The customer form shows delivery in the sum when the rest of the order was already reported, as in mockup D. The refund itself follows `suggestRefund`.

## Stack rules since 2026-12-19

At most two worktree stacks next to `main`. E2E in one stack at a time, through `flock /tmp/kama-heavy.lock`. The Allegro sandbox works: only own test offers, no bulk operations.

## Parts

| Part | State | Branch |
|---|---|---|
| Wave 0 | done, reviewed (R1), fixed, with main's stock fix | merged |
| Z1, Z2, Z3, K1, K2, P1, P2 | in progress since 2026-12-19 | `feature/F8-<part>` |

TEST_SLOT: Z1 0, Z2 1, Z3 2, K1 3, K2 4, P1 5, P2 none (no int tests). One int run at a time.

## Next step

Merge in the order Z1, Z2, Z3, K2, K1, P1, P2 (typecheck and unit tests after each), then `npm run check`, reviews R1-R3, V1 and V2 in the stack.

Left for the coordinator: the backfill script was not run with `--write`; P24 refunds and InPost tracking of ShipX parcels are not checked in the sandbox.

## Wave 1 merged (2026-12-19)

All seven parts are merged. `npm run check` passes: 350 unit, 366 int, build. Next: reviews R1 to R3, then V1 and V2 in the stack.

- **P24 cannot be asked about refunds yet.** `GET /refund/by/orderId` answers 401 in the sandbox. The official documentation lists it outside the default services: the shop's account manager at P24 has to enable it, for the sandbox and for production. Sending a refund works without it. Until then "Sprawdź w Przelewy24", the job and "Spróbuj ponownie" end in EXTERNAL, and refunds finish by the notification or by hand.
- The P24 sandbox remembers `requestId` and `refundsUuid` of a refused request too. `tests/drivers/fakeP24Refunds.ts` does not do that yet.
- To check with a real sandbox purchase: the refund list once one refund exists, whether a partial refund sets the transaction to status 3, part then rest then too much, two approvals at once, the notification (signature, repeats, time limit), low balance, refunds made by hand.
- Before the launch: compare the withdrawal form template on `feature/F8-uruchomienie` with the text of the act, and put `AccessForm` on `/info/returns` itself (spec §3.1).
- Waits for the owner: the e-mail versions, whether a return without a sent confirmation shows in "Do zrobienia", retry after an explicit refusal without reading P24.
