import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CustomerThread,
  PageQuery,
} from "@/modules/customer-service/schemas";
import {
  getIndicator,
  getThread,
  getThreadList,
  readAttachment,
} from "@/modules/customer-service/server/queries";
import {
  markThreadOpened,
  saveNote,
} from "@/modules/customer-service/server/service";
import { refreshSummary } from "@/modules/customer-service/server/summary";
import { runAsSystem } from "@/server/auth/actor";
import { adminDB } from "@/server/firebase";
import {
  ANNA,
  addIssue,
  addThread,
  message,
  OFFER_ID,
  ORDER_ID,
  savedThread,
  seedClaimedOrder,
  seedThread,
} from "../../drivers/customerService";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildThread } from "../../fixtures/customer-thread";
import { buildOffer } from "../../fixtures/offer";
import { seedOffer } from "../../fixtures/seed";
import { isolateTests } from "../../support/intTests";

// Written by another agent.
vi.mock("@/modules/customer-service/server/salutation", () => ({
  salutationOf: () => ({
    form: "PANSTWO",
    source: "DEFAULT",
    explanation: "",
  }),
}));

isolateTests();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:21:00Z"));
  await connectFakeAllegro();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const query = (fields: Partial<PageQuery> = {}): PageQuery => ({
  filter: "open",
  q: "",
  sort: "filed",
  ...fields,
});
const claim = (fields: Partial<CustomerThread>) =>
  buildThread({
    source: "ISSUES",
    tab: "CLAIMS",
    allegroStatus: "CLAIM_SUBMITTED",
    ...fields,
  });

// K13
it("the list, its counters and the indicator agree, and a postponed claim is at the bottom", async () => {
  const later = {
    state: "REMINDER",
    reminderAt: "2026-12-18T06:00:00.000Z",
  } as const;
  const filed = (day: string) => ({
    firstBuyerMessageAt: `${day}T08:00:00.000Z`,
  });
  await seedThread(
    "issue_postponed",
    claim({
      ...filed("2026-12-13"),
      ...later,
      decisionDueDate: "2026-12-27T22:59:00.000Z",
    }),
  );
  await seedThread(
    "issue_urgent",
    claim({
      ...filed("2026-12-03"),
      ...later,
      decisionDueDate: "2026-12-16T22:59:00.000Z",
    }),
  );
  await seedThread(
    "issue_new",
    claim({
      ...filed("2026-12-12"),
      decisionDueDate: "2026-12-26T22:59:00.000Z",
      buyerLogin: "jan_k",
    }),
  );
  await seedThread(
    "issue_done",
    claim({
      ...filed("2026-11-12"),
      allegroStatus: "CLAIM_ACCEPTED",
      state: "RESOLVED",
      allegroOrderId: ORDER_ID,
    }),
  );
  await refreshSummary();

  const ids = async (fields?: Partial<PageQuery>) =>
    (await getThreadList(ANNA, "CLAIMS", query(fields))).rows.map(
      ({ id }) => id,
    );
  expect(await ids()).toEqual(["issue_new", "issue_urgent", "issue_postponed"]);
  expect(await ids({ sort: "due" })).toEqual([
    "issue_urgent",
    "issue_new",
    "issue_postponed",
  ]);
  expect(await ids({ filter: "closed" })).toEqual(["issue_done"]);
  // A search takes finished ones too, whatever the filter says.
  expect(await ids({ q: ORDER_ID.slice(0, 8) })).toEqual(["issue_done"]);
  expect(await ids({ q: "JAN_" })).toEqual(["issue_new"]);

  const list = await getThreadList(ANNA, "CLAIMS", query());
  expect(list.counts.CLAIMS).toEqual({ count: 2, isUrgent: true });
  expect(list.selectedId).toBe("issue_new");
  expect(list.nextOpen?.id).toBe("issue_urgent");
  expect(await getIndicator(ANNA)).toMatchObject({
    total: 2,
    urgentClaims: 1,
    preview: [{ threadId: "issue_urgent" }, { threadId: "issue_new" }],
  });
});

describe("the open thread", () => {
  // A session cannot be made on a fixed day: the Auth emulator compares its token with the real clock.
  const openClaim = () =>
    runAsSystem("qstash", () => getThread(ANNA, "issue_c1"));

  beforeEach(async () => {
    const offerId = await seedOffer(
      buildOffer({
        sellingPrices: { DTC: "110.00", AL1: "120.00" },
        allegroOffersIds: { AL1: { "38": OFFER_ID } },
        availability: { "39": { value: "1" }, "38": { value: "0" } },
      }),
    );
    const orderId = await seedClaimedOrder();
    const order = adminDB.collection("orders").doc(orderId);
    const { lineItems } = (await order.get()).data() as {
      lineItems: { offer: { id: string } }[];
    };
    lineItems[0].offer.id = offerId;
    await order.update({
      lineItems,
      shipment: {
        isCreated: true,
        isPickupOrdered: false,
        isPickupAvailable: false,
        shipmentIds: {},
        parcelNumbers: ["parcel-1"],
        carrier: "Inpost",
      },
    });
    fake.customerService.parcels.set("parcel-1", [
      { code: "DELIVERED", occurredAt: "2026-12-04T11:00:00Z" },
      { code: "IN_TRANSIT", occurredAt: "2026-12-03T11:00:00Z" },
    ]);
    addIssue("c1", [message("buyer", "m1", "2026-12-12T07:00:00Z")], {
      chat: {
        lastMessage: { status: "NEW", createdAt: "2026-12-12T07:00:00Z" },
        initialMessage: { id: "m1", text: "Treść m1" },
      },
      expectations: [{ name: "REFUND" }],
      right: "COMPLAINT",
      attachments: [
        {
          fileName: "but.jpg",
          url: "https://api.allegro.pl/sale/issues/attachments/photo-1",
        },
      ],
    });
    await seedThread(
      "issue_c1",
      claim({
        allegroId: "c1",
        allegroOrderId: ORDER_ID,
        allegroOfferId: OFFER_ID,
        reason: "DEFECT_FOUND_DURING_USE",
        decisionDueDate: "2026-12-28T22:59:00.000Z",
      }),
    );
  });

  it("holds the conversation, the offer, the order and the claim", async () => {
    const view = await openClaim();
    expect(view.conversation).toEqual({
      status: "OK",
      lastMessageId: "m1",
      messages: [
        {
          id: "m1",
          from: "BUYER",
          at: "2026-12-12T07:00:00.000Z",
          text: "Treść m1",
          attachments: [{ id: "photo-1", name: "but.jpg", kind: "IMAGE" }],
        },
      ],
    });
    expect(view.offer).toMatchObject({
      price: 12000,
      sizes: [
        { size: "38", stock: 0 },
        { size: "39", stock: 1 },
      ],
    });
    expect(view.order).toMatchObject({
      number: "7f3c2a91",
      total: 20000,
      refunds: [],
      refundState: "NONE",
      shipment: {
        status: "doręczona",
        deliveredAt: "2026-12-04T11:00:00.000Z",
      },
    });
    expect(view.claim).toMatchObject({
      expectation: "Zwrot pieniędzy",
      itemValue: 10000,
      itemSize: "38",
      returnReminderDay: "2026-12-22",
      isReturnTooLate: false,
      daysFromDelivery: 8,
      decision: null,
      refund: { status: "NOT_YET" },
    });
    expect(view).toMatchObject({
      reason: "Wada wykryta podczas użytkowania",
      allegroStatus: "Zgłoszona",
      replySubjectKey: "thread_issue_c1_m_m1_reply",
      canSend: true,
    });
  });

  it("offers a refund only when it is sure that no money went back and what was decided", async () => {
    const decide = async (decidedAt: string | null) => {
      const issue = fake.customerService.issues.get("c1");
      if (issue) issue.fields.currentState = { status: "CLAIM_ACCEPTED" };
      await seedThread("issue_c1", {
        ...(await savedThread("issue_c1")),
        claimProgress: {
          resolution: "REFUND",
          partialAmount: null,
          returnMethod: "RETURN_NOT_REQUIRED",
          messageId: "m2",
          decidedAt,
        },
      });
    };
    const refund = async () => (await openClaim()).claim?.refund;
    const refunded = (createdAt: string) => ({
      id: "r1",
      status: "SUCCESS",
      createdAt,
      totalValue: { amount: "50.00", currency: "PLN" },
      lineItems: [],
    });

    await decide("2026-12-13T09:00:00.000Z");
    expect(await refund()).toMatchObject({ status: "TO_DO", amount: 10000 });
    fake.customerService.refunds = [refunded("2026-12-10T09:00:00Z")];
    expect(await refund()).toMatchObject({ status: "IN_SALES_CENTER" });
    fake.customerService.refunds = [refunded("2026-12-13T10:00:00Z")];
    expect(await refund()).toMatchObject({ status: "DONE", amount: 5000 });
    // An entry that cannot be read may be a refund.
    fake.customerService.refunds = [{ id: "odd" }];
    expect(await refund()).toMatchObject({ status: "UNKNOWN" });
    // Decided, but not by the panel: the solution is not known.
    fake.customerService.refunds = [];
    await decide(null);
    expect(await refund()).toMatchObject({ status: "UNKNOWN" });
  });

  it("works without Allegro", async () => {
    fake.customerService.fault = () => ({ carriedOut: false, reply: 500 });
    expect(await openClaim()).toMatchObject({
      conversation: { status: "UNAVAILABLE" },
      claim: null,
      canSend: false,
      order: { refunds: null, refundState: null, shipment: { at: null } },
      offer: { price: 12000 },
    });
  });

  it("reads only a file of this conversation", async () => {
    const read = (attachmentId: string) =>
      readAttachment(ANNA, { threadId: "issue_c1", attachmentId });
    expect(await read("photo-1")).toMatchObject({
      name: "but.jpg",
      // Not from the name: the content is no picture.
      mimeType: "application/octet-stream",
    });
    await expect(read("photo-2")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

it("finds the offer of a question without an order, and shows who else has the thread open", async () => {
  addThread("t1", [message("buyer", "m1", "2026-12-14T07:00:00Z")]);
  await seedOffer(
    buildOffer({ allegroOffersIds: { AL1: { "38": "offer-of-question" } } }),
  );
  await seedThread(
    "msg_t1",
    buildThread({ allegroOfferId: "offer-of-question" }),
  );
  await adminDB.doc("users/ewa").set({ firstName: "Ewa" });
  const ewa = { kind: "user", userId: "ewa", role: "ADMIN" } as const;
  expect(await markThreadOpened(ewa, "msg_t1")).toEqual({ openedBy: null });
  expect(await markThreadOpened(ANNA, "msg_t1")).toEqual({ openedBy: "Ewa" });
  await saveNote(ANNA, { threadId: "msg_t1", note: "Sprawdzić w magazynie" });
  const [row] = (await getThreadList(ANNA, "MESSAGES", query())).rows;
  expect(row).toMatchObject({
    offerName: "Sneakersy Marka czarne",
    openedBy: "Ewa",
    topic: "Rozmiar 38",
  });
});
