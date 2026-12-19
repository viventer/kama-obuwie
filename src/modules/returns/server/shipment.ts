import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type { ReturnOperationResult, StoredStoreReturn } from "../schemas";
import { notImplemented } from "./not-implemented";

// F8 Z3.

/**
 * Creates a return in InPost valid for 14 days and adds its code to `inpost`, status CREATED. Called by `submitReturn`
 * and `sendNewCode`; private, it sends no e-mail. InPost is asked once: without an answer nothing is repeated and
 * `issued` is false, because a second request could make a second code (spec §8). It never throws for InPost.
 * A first code that failed leaves NEEDS_CHECK with NO_CODE, a new code that failed leaves the status as it was.
 */
export async function issueCode(
  _storeReturn: StoredStoreReturn,
): Promise<{ issued: boolean; storeReturn: StoredStoreReturn }> {
  return notImplemented("returns.issueCode");
}

/**
 * "Wyślij nowy kod" and "Utwórz kod i wyślij klientowi". For CREATED, EXPIRED and NEEDS_CHECK with NO_CODE. The old
 * parcel stays in `inpost` and is tracked too. Sends the first code with the confirmation, a later one as a new code; an
 * e-mail that failed is a warning and an entry in the history. Two clicks at once give one code: CREATED allows another
 * CREATED, so the status does not stop the second one. Take a lock in Redis for this return before InPost is asked; the
 * second click gets CONFLICT.
 * Errors: NOT_FOUND, CONFLICT in another status or during another click, EXTERNAL when InPost gave no code.
 */
export async function sendNewCode(
  actor: Actor,
  _input: { returnId: string },
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.sendNewCode");
}

/**
 * "Odśwież statusy" and the job. Asks InPost about every parcel of the returns in CREATED and SENT, and in EXPIRED until
 * 30 days after the newest `expiresAt`, because a parcel can arrive after the code expired. 10 numbers per request. Moves
 * them to SENT or DELIVERED. The first parcel that moves decides. An empty answer means no events.
 * A return whose status changed while InPost was asked is skipped: an employee was faster, and that is no error.
 * Saves the time with `saveRefreshedAt` only when InPost answered every request.
 * `delivered`: the order numbers of the returns that have just become DELIVERED, for the message in the panel.
 * Errors: CONFLICT without the InPost keys ("Śledzenie paczek InPost nie jest skonfigurowane."), EXTERNAL when InPost
 * failed; what was read before stays saved.
 */
export async function refreshParcels(
  actor: Actor,
): Promise<{ checked: number; changed: number; delivered: string[] }> {
  authorize(actor, "panel.access");
  return notImplemented("returns.refreshParcels");
}
