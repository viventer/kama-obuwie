# F8 progress

State on 2026-12-19. No application code yet. Removed when F8 is merged to `main` (implementation.md §10).

## Blocked by

1. **InPost reply.** The owner has it, but has not pasted it in the F8 thread yet. Compare it with spec §7 (access to Returns API and Tracking API, test and production, scopes, `organizationId`, contract, price, date). Never write company data, the contract number, the mail or keys to the repository.
2. **DevBucket migration.** The owner paused new work. No dev stack and no build until the owner or the orchestrator says the migration is finished.
3. **The owner's approval of the start**, after the comparison from point 1.

## Plan refresh: what differs from implementation.md (2026-12-11)

Variant B and the seven agents stay. Proposed corrections, not yet confirmed by the owner:

- **Base:** merge `main` into the F8 branch before wave 0 (F12 was merged on 2026-12-19).
- **Client form:** `docs/architecture.md` wants route handlers in `src/app/api` for store guests, not server actions. Wave 0 owns them and their entries in `tests/int/auth-matrix/policy.ts`.
- **Status refresh:** the job follows `src/app/api/jobs/promotions-refresh/route.ts`. Extra files: `AUTOMATIC_TASKS` in `src/server/background-actions/system-tasks.ts` and `systemTasks` in `src/modules/background-actions/server/system-tasks.ts`. The schedule needs the Polish time zone.
- **Panel:** controls from `@/components/admin/ui` (32 px, Biome rule), 2 px corners, also where the mockup differs. `src/components/ui/alert.tsx` already exists.
- **Refund data:** an order holds one `refund`, and `getRefundMethod` refuses the next one. Keep each store refund in `returns` and the total in the order.
- **Delivery date:** nothing stores it for shop orders. Proposal: ask InPost when the return is submitted and fall back to the send date (spec §3.2). Not tested.
- **Old bugs from the end of spec §9:** the refund link and matching items by ID are already fixed in code (read, not run). Missing Allegro reason translations (e.g. `TOO_SMALL`) remain.
- **Sales stats:** `reconcileOrderSale` counts an order by its status only, so a partial refund does not lower revenue.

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

## Next step

Get the InPost reply, compare it, show the owner the effects and ask about the start.
