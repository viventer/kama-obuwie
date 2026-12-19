import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { notImplemented } from "./not-implemented";

/**
 * F8 Z3. The job at 12:00, 14:00 and 16:00. Safe to repeat; one failed step does not stop the others, the first error is
 * thrown at the end so QStash tries again:
 * 1. `refreshParcels`, skipped without InPost keys,
 * 2. CREATED becomes EXPIRED two days after `expiresAt` of the newest code, not on the minute, and only after step 1
 *    succeeded: the parcel could have been sent on the last day and InPost reports it later,
 * 3. `checkPendingRefunds`, for P24 notifications that never came,
 * 4. deletes `bankAccount` 30 days after `refund.refundedAt`, and 30 days after `statusChangedAt` in REJECTED and EXPIRED
 *    (owner, 2026-12-19). An expired return is tracked for a shorter time, so a parcel that comes late still finds it.
 */
export async function runReturnsJob(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");
  return notImplemented("returns.runReturnsJob");
}
