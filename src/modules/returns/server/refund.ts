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

// F8 Z2. The order of work is always: the change of status in a transaction (`changeReturn`), so a second click or a
// second person gets CONFLICT, then the reservation in the order (`saveStoreRefund`), then P24. The stock goes back once,
// whatever P24 answers. The document and the e-mail wait for the money (`getResultSteps`).
// Errors of every operation: NOT_FOUND, CONFLICT in a status that does not allow it. Steps that fail after the save are
// warnings. `changeAvailability` does not say which item failed, so check what it changed before repeating it.

/**
 * "Zatwierdź i zwróć". For a P24 order in DELIVERED or HELD (CREATED, SENT with `parcelAtHand`). Saves the request ids,
 * asks P24 for the refund, restores the stock. Ends in REFUND_PENDING, or NEEDS_CHECK when P24 refused or did not answer.
 * The P24 order number is not kept in our order: take it from `lookupTransaction` for the COMPLETED session that is not
 * redundant. Errors also: CONFLICT when the refunds exceed the payment or the order is cash on delivery, INVALID for a
 * wrong quantity or an amount changed without `changeReason`.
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
 * and finds ours by `requestId`: done ends in DONE, waiting in REFUND_PENDING, rejected or missing in REFUND_REFUSED.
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
 * "Wpłata zwrócona" or "Wpłaty nie zwrócono" after a look at the P24 panel, only for REFUND_UNKNOWN. The first ends in
 * DONE with the document and the e-mail, the second in REFUND_REFUSED.
 */
export async function settleRefund(
  actor: Actor,
  _input: SettleRefund,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.settleRefund");
}

/**
 * "Spróbuj ponownie", only for REFUND_REFUSED. A new request with new ids, for the approved amount. Does not touch the
 * stock. Ends like `approveReturn`.
 */
export async function retryRefund(
  actor: Actor,
  _input: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.retryRefund");
}

/**
 * "Ponów" at one step, only when `getResultSteps` says FAILED. Repeats this step alone, never the money.
 * Errors also: EXTERNAL when it failed again.
 */
export async function retryStep(
  actor: Actor,
  _input: RetryStep,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.retryStep");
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
 * return by `refundsUuid` in `refund.refundsUuids`, compares the amount and the session, ends in DONE (document, e-mail)
 * or REFUND_REFUSED. A repeated or late one changes nothing. "ignored": not ours or it does not match, do not repeat.
 * Throws when it could not be saved; the route then asks P24 to come back.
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
