import "server-only";

import type { AllegroIssue } from "@/integrations/allegro/issues";
import { getPolandDateString } from "@/lib/datetime";
import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { getRefundMethod } from "@/modules/returns/refund-method";
import { getAllegroEnv } from "@/server/env";
import type { CustomerThread } from "../schemas";
import type { ClaimRefund, ClaimView, ThreadMessage } from "../types";
import { isoTime } from "./conversation";
import { addWorkingDays, daysBetween } from "./dates";
import { basisLabel, expectationLabel } from "./labels";
import type { OrderData } from "./order-context";
import { isUnfinished } from "./queue";

export const salesCenter = (path = ""): string =>
  `https://salescenter.allegro.com${
    getAllegroEnv().NEXT_PUBLIC_ALLEGRO_BASE_URL.includes("allegrosandbox")
      ? ".allegrosandbox.pl"
      : ""
  }${path}`;

const claimedLine = (
  issue: AllegroIssue,
  order: StoredOrder | undefined,
): StoredOrder["lineItems"][number] | undefined => {
  const offerId = issue.offer?.id;
  return offerId
    ? order?.lineItems.find(({ offer }) => offer.allegroId === offerId)
    : undefined;
};

/** The value of the claimed pieces, the most of a partial refund (K12). Null when it is not known for sure. */
export function claimedValue(
  issue: AllegroIssue,
  order: StoredOrder | undefined,
): number | null {
  const line = claimedLine(issue, order);
  const quantity = issue.offer?.quantity;
  return line && quantity && quantity > 0
    ? toGrosze(line.price.amount) * Math.min(quantity, line.quantity)
    : null;
}

/** When to remind about the decision after a return: 2 working days before the due date, today at the earliest (K10). */
export function returnReminder(
  decisionDueAt: string,
  now: Date,
): { day: string; isTooLate: boolean } {
  const today = getPolandDateString(now);
  const day = addWorkingDays(getPolandDateString(new Date(decisionDueAt)), -2);
  return day <= today
    ? { day: today, isTooLate: true }
    : { day, isTooLate: false };
}

export function toClaimView(input: {
  thread: CustomerThread;
  issue: AllegroIssue;
  messages: ThreadMessage[] | null;
  order: OrderData | null;
  deliveredAt: string | null;
  now: Date;
}): ClaimView {
  const { issue, messages, order, deliveredAt, now } = input;
  const { status } = issue.currentState;
  // Allegro knows more than our last reading.
  const thread = { ...input.thread, allegroStatus: status };
  const filedAt = isoTime(issue.openedDate);
  const decisionDueAt = issue.decisionDueDate
    ? isoTime(issue.decisionDueDate)
    : null;
  const progress = thread.claimProgress;
  const itemValue = claimedValue(issue, order?.stored);
  const reminder = decisionDueAt ? returnReminder(decisionDueAt, now) : null;
  const decision = decisionOf(thread, itemValue);
  const { returnRequired } = issue.currentState;
  return {
    filedAt,
    decisionDueAt,
    expectation: expectationLabel(issue.expectations?.[0]?.name),
    basis: basisLabel(issue.right),
    isFreeReturnAvailable: issue.currentState.isFreeReturnAvailable ?? false,
    returnRequest: progress
      ? {
          // Null: asked for in Sales Center, so there was a return.
          isRequired: progress.returnMethod !== "RETURN_NOT_REQUIRED",
          method: progress.returnMethod,
          sentAt:
            messages?.find(({ id }) => id === progress.messageId)?.at ?? null,
        }
      : typeof returnRequired === "boolean"
        ? { isRequired: returnRequired, method: null, sentAt: null }
        : null,
    decision,
    unfinished:
      progress && isUnfinished(thread)
        ? {
            resolution: progress.resolution,
            partialAmount: progress.partialAmount,
          }
        : null,
    itemValue,
    itemSize: claimedLine(issue, order?.stored)?.offer.size ?? null,
    returnReminderDay: reminder?.day ?? null,
    isReturnTooLate: decision === null && (reminder?.isTooLate ?? false),
    daysFromDelivery: deliveredAt
      ? daysBetween(
          getPolandDateString(new Date(deliveredAt)),
          getPolandDateString(new Date(filedAt)),
        )
      : null,
    refund: claimRefund(decision, order),
  };
}

/**
 * The solution is known only when Allegro took the decision from the panel. A claim accepted in Sales Center, or by
 * Allegro after the due date, may have another one than `claimProgress`, and the amount to pay back comes from it.
 */
export function decisionOf(
  { allegroStatus, claimProgress }: CustomerThread,
  itemValue: number | null,
): ClaimView["decision"] {
  if (allegroStatus === "CLAIM_REJECTED")
    return {
      status: "REJECTED",
      resolution: null,
      amount: null,
      decidedAt: null,
    };
  if (allegroStatus !== "CLAIM_ACCEPTED") return null;
  const ours = claimProgress?.decidedAt ? claimProgress : null;
  return {
    status: "ACCEPTED",
    resolution: ours?.resolution ?? null,
    amount:
      ours?.resolution === "REFUND" ? itemValue : (ours?.partialAmount ?? null),
    decidedAt: ours?.decidedAt ?? null,
  };
}

/** What to do with the money after the decision. "Zwróć wpłatę" only when it is sure that nothing was sent yet. */
export function claimRefund(
  decision: ClaimView["decision"],
  order: OrderData | null,
): ClaimRefund {
  if (!decision) return { status: "NOT_YET" };
  const { status, resolution, amount, decidedAt } = decision;
  if (status === "REJECTED" || resolution === "EXCHANGE")
    return { status: "NOT_NEEDED" };
  const unknown: ClaimRefund = {
    status: "UNKNOWN",
    href: salesCenter("/orders"),
  };
  if (amount === null || !decidedAt || !order) return unknown;
  const method = getRefundMethod(order.stored);
  // Cash on delivery has no payment in Allegro and no refund form: the money goes back by a transfer.
  if (method === "TRANSFER") return { status: "BY_TRANSFER", amount };
  if (!order.refunds) return unknown;

  const later = order.refunds.filter(
    ({ createdAt }) => Date.parse(createdAt) >= Date.parse(decidedAt),
  );
  if (later.length > 0)
    return {
      status: "DONE",
      amount: later.reduce(
        (sum, { totalValue }) => sum + toGrosze(totalValue.amount),
        0,
      ),
      at: isoTime(later[0].createdAt),
    };
  if (order.refunds.length > 0 || method === "REFUNDED")
    return { status: "IN_SALES_CENTER", amount, href: salesCenter("/orders") };
  if (method !== "ALLEGRO") return unknown;
  return {
    status: "TO_DO",
    amount,
    href: `/admin-panel/orders/allegro/send-refund/${order.stored.id}`,
  };
}
