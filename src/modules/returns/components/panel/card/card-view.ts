import {
  getResultSteps,
  type ResultSteps,
} from "@/modules/returns/result-steps";
import type { ReturnCard } from "@/modules/returns/schemas";
import { canChangeStatus, type ReturnState } from "@/modules/returns/status";

/**
 * What the card offers for a return. Which changes of status are allowed comes only from `canChangeStatus`, the steps
 * only from `getResultSteps`; this file maps them to buttons and repeats neither.
 *
 * - DECIDE: approve, hold or reject. Before InPost reports the delivery the employee first ticks "Mam tę paczkę u siebie".
 * - NEW_CODE: the code expired or InPost never gave one. A new code comes first, the decisions are behind one more click.
 * - RESULT: money was asked for. The steps, and the way out when P24 did not answer or refused.
 * - REJECTED, CLOSED: nothing to do.
 */
export type CardView = {
  mode: "DECIDE" | "NEW_CODE" | "RESULT" | "REJECTED" | "CLOSED";
  canApprove: boolean;
  canHold: boolean;
  canReject: boolean;
  canNewCode: boolean;
  /** "Mam tę paczkę u siebie" is required: InPost has not reported the parcel as delivered. */
  needsParcelAtHand: boolean;
  recovery: {
    /** "Sprawdź w Przelewy24". */
    check: boolean;
    /** "Wpłata zwrócona" after a look at the P24 panel. */
    settleDone: boolean;
    /** "Wpłaty nie zwrócono". Only when P24 did not answer. */
    settleNotDone: boolean;
    /** "Spróbuj ponownie". Only after a refusal. */
    retry: boolean;
  };
  steps: ResultSteps | null;
};

export function getCardView(card: ReturnCard, now: Date): CardView {
  const { status, problem, refund } = card.return;
  const state: ReturnState = { status, problem };
  const can = (to: ReturnState) => canChangeStatus(state, to);

  const undecided = !refund;
  const canApprove =
    undecided &&
    can({ status: card.order.payment === "COD" ? "DONE" : "REFUND_PENDING" });
  const canHold = undecided && can({ status: "HELD" });
  const canReject = undecided && can({ status: "REJECTED" });
  const canNewCode = undecided && can({ status: "CREATED" });

  const refundProblem = status === "NEEDS_CHECK" ? problem : null;
  const recovery = {
    check:
      Boolean(refund) &&
      (status === "REFUND_PENDING" || refundProblem === "REFUND_UNKNOWN") &&
      can({ status: "DONE" }),
    settleDone:
      Boolean(refund) &&
      (refundProblem === "REFUND_UNKNOWN" ||
        refundProblem === "REFUND_REFUSED") &&
      can({ status: "DONE" }),
    settleNotDone:
      refundProblem === "REFUND_UNKNOWN" &&
      can({ status: "NEEDS_CHECK", problem: "REFUND_REFUSED" }),
    retry:
      refundProblem === "REFUND_REFUSED" && can({ status: "REFUND_PENDING" }),
  };

  return {
    mode: getMode(card, { canApprove, canHold, canReject, canNewCode }),
    canApprove,
    canHold,
    canReject,
    canNewCode,
    needsParcelAtHand: status !== "DELIVERED" && status !== "HELD",
    recovery,
    steps: getResultSteps(card.return, now),
  };
}

function getMode(
  { return: { status, problem, refund } }: ReturnCard,
  can: Pick<CardView, "canApprove" | "canHold" | "canReject" | "canNewCode">,
): CardView["mode"] {
  if (status === "REJECTED") return "REJECTED";
  if (refund) return "RESULT";
  if (can.canNewCode && (status === "EXPIRED" || problem === "NO_CODE")) {
    return "NEW_CODE";
  }
  return can.canApprove || can.canHold || can.canReject ? "DECIDE" : "CLOSED";
}

/** The first parcel that moved: after a new code the customer may still use the old one. */
export function getParcelMoves({
  inpost,
}: Pick<ReturnCard["return"], "inpost">): {
  sentAt: string | null;
  deliveredAt: string | null;
} {
  const first = (dates: (string | undefined)[]) =>
    dates.filter((date) => date !== undefined).sort()[0] ?? null;
  return {
    sentAt: first(inpost.map(({ sentAt }) => sentAt)),
    deliveredAt: first(inpost.map(({ deliveredAt }) => deliveredAt)),
  };
}
