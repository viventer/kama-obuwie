import "server-only";

import type { OpenLink, OpenOrder, RequestLink } from "../schemas";
import { notImplemented } from "./not-implemented";

// F8 Z1. Called by a store guest from `src/app/api/returns`, without an access check: the number with the e-mail, or
// the link, is the proof. `limitFormUse` has already run. No message may say whether an e-mail or a number is known.

/**
 * "Dalej" with the order number and the e-mail. Finds the order with `findStoreOrder` and opens a session
 * (`openSession`) for this one order. After success it clears the attempts of the e-mail (`clearFormUse`).
 * Errors: NOT_FOUND, the same for a wrong number, a wrong e-mail and an Allegro order.
 */
export async function openOrder(_input: OpenOrder): Promise<{
  orderId: string;
}> {
  return notImplemented("returns.openOrder");
}

/**
 * "Nie mam numeru zamówienia" and "Wyślij nowy link". When `findStoreOrdersByEmail` finds orders, saves the hash of a
 * random token (`hashToken`) in Redis for 30 minutes and sends `sendAccessLinkEmail` with the address
 * `/info/returns/form/link#<token>`: what follows # never reaches a server log.
 * Always ends the same way: a failure is only logged, also when the e-mail is unknown. The time of the answer must not
 * tell them apart either, so the work after the search goes to `after()` from `next/server`.
 */
export async function requestLink(_input: RequestLink): Promise<void> {
  return notImplemented("returns.requestLink");
}

/**
 * The page opened from the e-mail sends the token with a POST, so a mail scanner that only reads the address does not use
 * it up. Deletes the token (GETDEL) and opens a session for all store orders of the e-mail.
 * Errors: NOT_FOUND when the link was used or has expired.
 */
export async function openLink(_input: OpenLink): Promise<void> {
  return notImplemented("returns.openLink");
}
