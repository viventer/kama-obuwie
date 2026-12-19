import "server-only";

import type { SubmitReturn } from "../schemas";
import { notImplemented } from "./not-implemented";

/**
 * F8 Z1. "Potwierdzam zwrot". Called by a store guest without an access check: the order must be in their session
 * (`readSession`). Order of work:
 * 1. Asks InPost tracking for the delivery date of `order.shipment.parcelNumbers.at(-1)`, when `order.deliveredAt` is
 *    missing, and keeps it with `saveDeliveryDate`. No answer or no delivery event: the send date counts.
 * 2. In one transaction over all returns of the order: `getOrderRefusal`, the available pairs, the account for cash on
 *    delivery. Saves the return in NEEDS_CHECK with NO_CODE, so a crash later leaves something to repeat.
 * 3. `issueCode`, then the confirmation with the code or without it.
 * Guarantees: no pair is reported twice, also by two requests at once; from step 2 on the customer gets a success.
 * Errors: UNAUTHORIZED without a session, NOT_FOUND for an order outside it, CONFLICT for shoes already reported or an
 * order that cannot be returned, INVALID for a wrong quantity or account.
 */
export async function submitReturn(
  _input: SubmitReturn,
): Promise<{ returnId: string }> {
  return notImplemented("returns.submitReturn");
}
