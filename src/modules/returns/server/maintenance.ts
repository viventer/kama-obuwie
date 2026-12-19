import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { isInpostGlobalConfigured } from "@/server/env";
import { logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { StoredStoreReturn, StoreReturn } from "../schemas";
import { changeReturnIf } from "./change-if";
import { checkPendingRefunds } from "./refund";
import { RETURNS } from "./return-document";
import { newestExpiry, refreshParcels } from "./shipment";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A code is not closed on its last day: a parcel put into a locker that day is reported by InPost later. */
const EXPIRY_GRACE_DAYS = 2;

/** How long an account number stays after the refund, the rejection or the expiry (owner, 2026-12-19). */
const ACCOUNT_DAYS = 30;

const SYSTEM = { kind: "SYSTEM" } as const;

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

  const failures: unknown[] = [];
  const attempt = async (step: string, run: () => Promise<unknown>) => {
    try {
      await run();
      return true;
    } catch (error) {
      logError(`returns.job.${step}`, error);
      failures.push(error);
      return false;
    }
  };

  const refreshed =
    isInpostGlobalConfigured() &&
    (await attempt("parcels", () => refreshParcels(actor)));
  if (refreshed) await attempt("expiry", () => expireCodes(Date.now()));
  await attempt("refunds", () => checkPendingRefunds(actor));
  await attempt("accounts", () => deleteOldAccounts(Date.now()));

  if (failures.length > 0) throw failures[0];
}

const readReturns = async (
  query: FirebaseFirestore.Query,
): Promise<StoredStoreReturn[]> =>
  (await query.get()).docs.map((doc) => ({
    ...(doc.data() as StoreReturn),
    id: doc.id,
  }));

/** Runs `change` for every return, and throws the first failure only after the last one. */
async function forEach<T>(
  items: T[],
  change: (item: T) => Promise<unknown>,
): Promise<void> {
  const failures: unknown[] = [];
  for (const item of items) {
    try {
      await change(item);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
}

const isExpired = (
  { status, inpost }: Pick<StoreReturn, "status" | "inpost">,
  now: number,
): boolean =>
  status === "CREATED" &&
  inpost.length > 0 &&
  now >= newestExpiry({ inpost }) + EXPIRY_GRACE_DAYS * DAY_MS;

async function expireCodes(now: number): Promise<void> {
  const created = await readReturns(
    adminDB.collection(RETURNS).where("status", "==", "CREATED"),
  );
  await forEach(
    created.filter((storeReturn) => isExpired(storeReturn, now)),
    ({ id }) =>
      changeReturnIf(
        id,
        // An employee or a refresh may have moved it since it was read.
        (current) => (isExpired(current, now) ? { status: "EXPIRED" } : null),
        { by: SYSTEM, text: "Kod nadania wygasł." },
      ),
  );
}

/** When the account number may go, or false while the return is open. */
function isAccountDue(
  { status, refund, statusChangedAt, bankAccount }: StoreReturn,
  now: number,
): boolean {
  if (!bankAccount) return false;
  const since =
    status === "DONE"
      ? (refund?.refundedAt ?? statusChangedAt)
      : status === "REJECTED" || status === "EXPIRED"
        ? statusChangedAt
        : null;
  return since !== null && now >= Date.parse(since) + ACCOUNT_DAYS * DAY_MS;
}

async function deleteOldAccounts(now: number): Promise<void> {
  // Only returns that hold a number: cash on delivery, and until the number is deleted.
  const withAccount = await readReturns(
    adminDB.collection(RETURNS).where("bankAccount.number", ">", ""),
  );
  await forEach(
    withAccount.filter((storeReturn) => isAccountDue(storeReturn, now)),
    ({ id }) =>
      changeReturnIf(
        id,
        (current) =>
          isAccountDue(current, now) ? { bankAccount: undefined } : null,
        // The history never holds the number.
        { by: SYSTEM, text: "Numer konta usunięty po 30 dniach." },
      ),
  );
}
