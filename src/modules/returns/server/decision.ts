import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import {
  asksAboutParcel,
  type HistoryActor,
  type HoldReturn,
  REJECTION_REASON_LABELS,
  type RejectReturn,
  type ReturnOperationResult,
  type StoredStoreReturn,
} from "../schemas";
import {
  buildReturnEmail,
  sendReturnHeldEmail,
  sendReturnRejectedEmail,
} from "./emails";
import { noteFailedEmail, readOrderOf } from "./refund-steps";
import { changeReturn, toHistoryActor } from "./return-document";

// Both change neither the money nor the stock. An e-mail that failed is a warning and an entry in the history, the
// decision stays. A decision from NEEDS_CHECK sets `problem: null`.
// Errors of both: NOT_FOUND, CONFLICT in a status that does not allow it or without `parcelAtHand` before the delivery.

export const CHANGED = "Ten zwrot zmienił się w międzyczasie. Odśwież stronę.";

/**
 * Refuses a decision about a parcel unless it can still be made. `canChangeStatus` is not enough: it also lets a refund
 * in REFUND_UNKNOWN end in DONE, and a second approval there would be a second payout.
 */
export function requireDecidable(
  { status, problem, refund }: StoredStoreReturn,
  parcelAtHand: boolean,
): void {
  const isDelivered = status === "DELIVERED" || status === "HELD";
  const isEarlier =
    status === "CREATED" ||
    status === "SENT" ||
    status === "EXPIRED" ||
    problem === "NO_CODE";
  if (refund || (!isDelivered && !isEarlier)) {
    throw new AppError("CONFLICT", CHANGED);
  }
  if (isEarlier && !parcelAtHand) {
    throw new AppError(
      "CONFLICT",
      "InPost nie potwierdził jeszcze dostarczenia tej paczki. Zaznacz „Mam tę paczkę u siebie”.",
    );
  }
}

/** "Wstrzymaj i wyślij e-mail". DELIVERED (CREATED, SENT, EXPIRED, NO_CODE with the parcel at hand) becomes HELD. */
export async function holdReturn(
  actor: Actor,
  { returnId, parcelAtHand, text }: HoldReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const by = await toHistoryActor(actor);
  const held = await changeReturn(
    returnId,
    (current) => {
      requireDecidable(current, parcelAtHand);
      const at = new Date().toISOString();
      return { status: "HELD", problem: null, hold: { text, at } };
    },
    { by, text: "Zwrot wstrzymany" },
  );
  return tellCustomer(held, by, "o wstrzymaniu zwrotu", async () =>
    sendReturnHeldEmail({
      ...buildReturnEmail(held, await readOrderOf(held)),
      text,
    }),
  );
}

/** "Odrzuć i wyślij e-mail". Like above, also from HELD. The e-mail asks about the parcel when `asksAboutParcel`. */
export async function rejectReturn(
  actor: Actor,
  { returnId, parcelAtHand, reason, message }: RejectReturn,
): Promise<ReturnOperationResult> {
  authorize(actor, "panel.access");

  const by = await toHistoryActor(actor);
  const rejected = await changeReturn(
    returnId,
    (current) => {
      requireDecidable(current, parcelAtHand);
      const at = new Date().toISOString();
      return {
        status: "REJECTED",
        problem: null,
        rejection: { reason, message, at },
      };
    },
    { by, text: `Zwrot odrzucony: ${REJECTION_REASON_LABELS[reason]}` },
  );
  return tellCustomer(rejected, by, "o odrzuceniu zwrotu", async () =>
    sendReturnRejectedEmail({
      ...buildReturnEmail(rejected, await readOrderOf(rejected)),
      message,
      askAboutParcel: asksAboutParcel(reason),
    }),
  );
}

async function tellCustomer(
  { id, status }: StoredStoreReturn,
  by: HistoryActor,
  about: string,
  send: () => Promise<void>,
): Promise<ReturnOperationResult> {
  try {
    await send();
    return { status, warnings: [] };
  } catch (error) {
    logError("returns.decision.email", error, id);
    await noteFailedEmail(id, by, about);
    return {
      status,
      warnings: [
        `Decyzja jest zapisana, ale e-mail ${about} nie został wysłany. Napisz do klienta.`,
      ],
    };
  }
}
