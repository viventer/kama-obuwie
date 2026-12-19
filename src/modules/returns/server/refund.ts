import "server-only";

import type { P24RefundNotification } from "@/integrations/p24/refund";
import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  ApproveReturn,
  RetryStep,
  ReturnOperationResult,
  SettleRefund,
} from "../schemas";
import { notImplemented } from "./not-implemented";

// F8 Z2.
//
// Order of work: read what is needed (the P24 transaction too), then one `changeReturn` with `status` and `refund`
// together, which also reserves the refund in the order, then P24, then the rest. A second click or a second person gets
// CONFLICT from `changeReturn`. The document and the e-mail wait for the money (`getResultSteps`).
// Errors of every operation: NOT_FOUND, CONFLICT in a status that does not allow it. Steps that fail after the save are
// warnings. Leaving NEEDS_CHECK always sets `problem: null`.
//
// The order keeps its status after a full return and stays in the sales statistics (owner, 2026-12-19).
//
// Attempts at P24 (`refund.attempts`, newest last). A lost answer must never lead to a second payout:
// - "done" for ANY attempt ends in DONE, also from REFUND_REFUSED. "rejected" counts only for the newest attempt; for
//   an older one it changes nothing.
// - "Missing" in `getRefunds` within an hour of `startedAt` means "not known yet", never a refusal. Later the attempt is
//   UNCONFIRMED.
// - New ids only after the last attempt is REJECTED. After UNCONFIRMED the same `requestId`, `refundsUuid` and amount
//   are sent again with a new `startedAt`.
// - "exists" from `refundTransaction` means ask `getRefunds`, never pay.
//
// Stock, exactly once: `stockRestoreStartedAt` is set in the `changeReturn` that approves. Then one line at a time:
// `changeAvailability` with this line and `quantity` = `restock`, and its `stock[0]` saved before the next line. SAVED
// goes to `stockRestoredLineIds`, FAILED to `stockFailedLineIds`. MISSING and UNKNOWN go to neither, because a repeat
// does not help or could add the pairs twice; `getResultSteps` then asks to check the stock by hand. When every line
// with `restock` is SAVED, `stockRestoredAt` is set. A failure of Google or Allegro next to SAVED is only a warning.

/**
 * "Zatwierdź i zwróć". For a P24 order in DELIVERED or HELD (CREATED, SENT, EXPIRED and NO_CODE with `parcelAtHand`).
 * Saves the request ids, asks P24 for the refund, restores the stock whatever P24 answers. Ends in REFUND_PENDING, or
 * NEEDS_CHECK when P24 refused or did not answer.
 * The P24 order number is not kept in our order. Before any change take it from `lookupTransaction` for the COMPLETED
 * session that is not redundant, so an order that cannot be paid back stays as it was.
 * Errors also: CONFLICT when the order has no such session or P24 says it is not "verified" ("Zamówienie nie ma
 * zakończonej wpłaty w Przelewy24, więc nie ma czego zwrócić."), when it is cash on delivery, or when the refunds exceed
 * the payment or the ordered pairs; EXTERNAL when P24 does not answer the lookup; INVALID for a wrong quantity or an
 * amount changed without `changeReason`.
 */
export async function approveReturn(
  actor: Actor,
  _input: ApproveReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.approveReturn");
}

/**
 * "Wpłata została zwrócona" for cash on delivery: the transfer was already made in the bank. Same input and checks as
 * `approveReturn`, but it ends at once in DONE with the stock, the document and the e-mail. CONFLICT for a P24 order.
 * The account number may be gone already when the parcel came long after the code expired.
 */
export async function confirmTransferRefund(
  actor: Actor,
  _input: ApproveReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.confirmTransferRefund");
}

/**
 * "Sprawdź w Przelewy24", for REFUND_PENDING and NEEDS_CHECK with REFUND_UNKNOWN. Reads the refunds of the transaction
 * and finds ours by the `requestId` of every attempt: any done ends in DONE, any waiting in REFUND_PENDING, the newest
 * one rejected in REFUND_REFUSED (REJECTED). All missing: within an hour of `startedAt` nothing changes and a warning
 * says to check later, after that REFUND_REFUSED (UNCONFIRMED).
 * Errors also: EXTERNAL when P24 still does not answer; the return does not change.
 */
export async function checkRefund(
  actor: Actor,
  _input: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.checkRefund");
}

/**
 * "Wpłata zwrócona" or "Wpłaty nie zwrócono" after a look at the P24 panel. The first is for REFUND_UNKNOWN and
 * REFUND_REFUSED and ends in DONE with the document and the e-mail. The second is only for REFUND_UNKNOWN and ends in
 * REFUND_REFUSED with the attempt UNCONFIRMED: a person can be wrong, so a retry keeps its ids.
 */
export async function settleRefund(
  actor: Actor,
  _input: SettleRefund,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.settleRefund");
}

/**
 * "Spróbuj ponownie", only for REFUND_REFUSED, for the approved amount. First reads the refunds at P24 for every attempt:
 * any done ends in DONE and any waiting in REFUND_PENDING, both without a new request. Otherwise new ids when the last
 * attempt is REJECTED or P24 lists it as rejected, else the same ids again (see "Attempts" above). Does not touch the
 * stock. Ends like `approveReturn`. Errors also: EXTERNAL when P24 cannot be read; nothing is sent or changed.
 */
export async function retryRefund(
  actor: Actor,
  _input: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.retryRefund");
}

/**
 * "Ponów" at one step, only when `getResultSteps` says FAILED. Repeats this step alone, never the money. STOCK repeats
 * only `stockFailedLineIds`: the same `changeReturn` empties them and moves `stockRestoreStartedAt`, so a second click
 * gets CONFLICT. CHECK cannot be repeated.
 * Errors also: EXTERNAL when it failed again.
 */
export async function retryStep(
  actor: Actor,
  _input: RetryStep,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.retryStep");
}

/**
 * "Sprawdzone" next to the stock, only when `getResultSteps` says CHECK: an employee looked at the stock and corrected it
 * by hand when needed. Sets `stockRestoredAt` and adds who did it to the history. Changes no stock. The status stays.
 */
export async function confirmStockChecked(
  actor: Actor,
  _input: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.confirmStockChecked");
}

/** "Pobierz" at the document: a signed link. Errors: NOT_FOUND when there is no document yet. */
export async function getReturnDocumentLink(
  actor: Actor,
  _input: { returnId: string },
): Promise<string> {
  authorize(actor, "panel.access");
  return notImplemented("returns.getReturnDocumentLink");
}

/**
 * The P24 notification about a refund, after its signature was checked. No access check: P24 has no session. Finds the
 * return by `refundsUuid` in `refund.refundsUuids`, compares the amount and the session. Done for any attempt ends in
 * DONE (document, e-mail). Rejected for the newest attempt ends in REFUND_REFUSED, for an older one changes nothing.
 * A repeated one changes nothing. After DONE, a "rejected" of the attempt that was paid, or a "done" of another attempt
 * (a second payout), does not change the status: it is logged as an error and recorded in the history.
 * "ignored": not ours or it does not match, do not repeat. Throws when it could not be saved; the route then asks P24
 * to come back.
 */
export async function confirmRefund(
  _notification: P24RefundNotification,
): Promise<"done" | "ignored"> {
  return notImplemented("returns.confirmRefund");
}

/**
 * Private, for the job: `checkRefund` for every return in REFUND_PENDING for over an hour. One that P24 does not answer
 * about stays as it is.
 */
export async function checkPendingRefunds(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");
  return notImplemented("returns.checkPendingRefunds");
}
