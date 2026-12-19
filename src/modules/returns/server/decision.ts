import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  HoldReturn,
  RejectReturn,
  ReturnOperationResult,
} from "../schemas";
import { notImplemented } from "./not-implemented";

// F8 Z2. Both change neither the money nor the stock. An e-mail that failed is a warning and an entry in the history, the
// decision stays. A decision from NEEDS_CHECK sets `problem: null`.
// Errors of both: NOT_FOUND, CONFLICT in a status that does not allow it or without `parcelAtHand` before the delivery.

/** "Wstrzymaj i wyślij e-mail". DELIVERED (CREATED, SENT, EXPIRED, NO_CODE with the parcel at hand) becomes HELD. */
export async function holdReturn(
  actor: Actor,
  _input: HoldReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.holdReturn");
}

/** "Odrzuć i wyślij e-mail". Like above, also from HELD. The e-mail asks about the parcel when `asksAboutParcel`. */
export async function rejectReturn(
  actor: Actor,
  _input: RejectReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");
  return notImplemented("returns.rejectReturn");
}
