import {
  type CustomerThread,
  CustomerThreadSchema,
} from "@/modules/customer-service/schemas";

/** A saved thread of the message center with one message of the buyer. */
export const buildThread = (
  overrides: Partial<CustomerThread> = {},
): CustomerThread =>
  CustomerThreadSchema.parse({
    source: "MESSAGING",
    allegroId: "t1",
    tab: "MESSAGES",
    buyerLogin: "kupujacy_1",
    allegroOrderId: null,
    allegroOfferId: null,
    reason: "Rozmiar 38",
    allegroStatus: "OPEN",
    decisionDueDate: null,
    firstBuyerMessageAt: "2026-12-14T07:00:00.000Z",
    lastMessageAt: "2026-12-14T07:00:00.000Z",
    lastMessageId: "m1",
    lastMessageFrom: "BUYER",
    isFreeReturnAvailable: null,
    state: "TO_REPLY",
    reminderAt: null,
    note: null,
    proposal: null,
    answers: null,
    claimProgress: null,
    hasOurReply: false,
    updatedAt: "2026-12-14T07:05:00.000Z",
    ...overrides,
  } satisfies CustomerThread);
