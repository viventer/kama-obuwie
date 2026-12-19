import "server-only";

import type { SubmitReturn } from "../schemas";
import { notImplemented } from "./not-implemented";

/**
 * F8 Z1. "Potwierdzam zwrot". Called by a store guest without an access check: the order must be in their session
 * (`readSession`). Order of work:
 * 1. In one transaction over all returns of the order: `getOrderRefusal`, the available pairs, the account for cash on
 *    delivery. Saves the return in NEEDS_CHECK with NO_CODE, so a crash later leaves something to repeat. The delivery
 *    date is already in the order: `openOrder` and `openLink` asked for it.
 * 2. `issueCode`, then the confirmation with the code or without it. An e-mail that failed is logged and goes to the
 *    history, because the employee has to know that the customer has no confirmation.
 * Guarantees: no pair is reported twice, also by two requests at once; after step 1 the customer gets a success.
 * Errors: UNAUTHORIZED without a session, NOT_FOUND for an order outside it, CONFLICT for shoes already reported or an
 * order that cannot be returned, INVALID for a wrong quantity or account.
 */
export async function submitReturn(
  _input: SubmitReturn,
): Promise<{ returnId: string }> {
  return notImplemented("returns.submitReturn");
}
