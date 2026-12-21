import type { CustomerThread } from "@/modules/customer-service/schemas";
import { CustomerThreadSchema } from "@/modules/customer-service/schemas";
import { buildOrder } from "../fixtures/order";
import { seedOrder } from "../fixtures/seed";
import type { FakeMessage } from "./fakeCustomerService";
import { fake } from "./fakeServices";

/** Threads, claims and orders for the tests of customer service (F10). */

export const ANNA = { kind: "user", userId: "anna", role: "ADMIN" } as const;
export const SYSTEM = { kind: "system", name: "qstash" } as const;

export const ORDER_ID = "7f3c2a91-0000-4000-8000-000000000001";
export const OFFER_ID = "17845582240";

/** `USER` does not say the side, as at Allegro. */
export const message = (
  side: "buyer" | "ours" | "bot",
  id: string,
  createdAt: string,
  text = `Treść ${id}`,
): FakeMessage => ({
  id,
  createdAt,
  text,
  author:
    side === "bot"
      ? { role: "CHATBOT" }
      : { role: "USER", login: side === "buyer" ? "kupujacy_1" : "fixture" },
});

export function addThread(
  id: string,
  messages: FakeMessage[],
  options: { type?: string; fields?: Record<string, unknown> } = {},
): void {
  const { type = "COMMON", fields = {} } = options;
  fake.customerService.threads.set(id, { type, fields, messages });
}

/** A claim about one of two bought pieces, 100.00 each, due on 28 December. */
export function addIssue(
  id: string,
  chat: FakeMessage[],
  fields: Record<string, unknown> = {},
  currentState: Record<string, unknown> = {},
): void {
  fake.customerService.issues.set(id, {
    chat,
    fields: {
      type: "CLAIM",
      openedDate: chat[0].createdAt,
      decisionDueDate: "2026-12-28T22:59:00.000Z",
      checkoutForm: { id: ORDER_ID },
      offer: { id: OFFER_ID, quantity: 1 },
      reason: { type: "DEFECT_FOUND_DURING_USE" },
      currentState: {
        status: "CLAIM_SUBMITTED",
        isFreeReturnAvailable: true,
        ...currentState,
      },
      ...fields,
    },
  });
}

/** The order of the claim: two pieces of one offer, paid at Allegro. */
export async function seedClaimedOrder(): Promise<string> {
  const order = buildOrder("COD", {
    salesChannel: "AL1",
    allegroId: ORDER_ID,
    allegroPayment: {
      id: "payment-1",
      type: "ONLINE",
      finishedAt: "2026-12-01T10:00:00.000Z",
      paidAmount: { amount: "200.00", currency: "PLN" },
    },
    summary: { totalToPay: { amount: "200.00", currency: "PLN" } },
  });
  const [line] = order.lineItems;
  return seedOrder({
    ...order,
    lineItems: [
      {
        ...line,
        offer: { ...line.offer, allegroId: OFFER_ID },
        quantity: 2,
        price: { amount: "100.00", currency: "PLN" },
      },
    ],
  });
}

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

export async function seedThread(
  id: string,
  thread: CustomerThread,
): Promise<void> {
  const { adminDB } = await import("@/server/firebase");
  await adminDB.collection("customerThreads").doc(id).set(thread);
}

export async function savedThread(id: string): Promise<CustomerThread> {
  const { adminDB } = await import("@/server/firebase");
  const doc = await adminDB.collection("customerThreads").doc(id).get();
  return CustomerThreadSchema.parse(doc.data());
}
