import { beforeEach, describe, expect, it, vi } from "vitest";
import { claimSubjectKey } from "@/modules/customer-service/proposalKeys";
import type {
  AcceptClaim,
  ClaimChoices,
} from "@/modules/customer-service/schemas";
import {
  acceptClaim,
  finishClaim,
  sendMessage,
} from "@/modules/customer-service/server/service";
import { adminDB } from "@/server/firebase";
import {
  ANNA,
  addIssue,
  message,
  OFFER_ID,
  ORDER_ID,
  SYSTEM,
  savedThread,
  seedClaimedOrder,
  seedThread,
} from "../../drivers/customerService";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildThread } from "../../fixtures/customer-thread";
import { isolateTests } from "../../support/intTests";

isolateTests();

let orderId: string;
let logs: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:21:00Z"));
  await connectFakeAllegro();
  logs = [];
  vi.spyOn(console, "error").mockImplementation((...args) => {
    logs.push(args.join(" "));
  });
  orderId = await seedClaimedOrder();
  await newClaim();
});

async function newClaim(
  fields: Record<string, unknown> = {},
  currentState: Record<string, unknown> = {},
): Promise<void> {
  const claim = [message("buyer", "m1", "2026-12-14T07:00:00Z")];
  addIssue("c1", claim, fields, currentState);
  await seedThread(
    "issue_c1",
    buildThread({
      source: "ISSUES",
      allegroId: "c1",
      tab: "CLAIMS",
      allegroOrderId: ORDER_ID,
      allegroOfferId: OFFER_ID,
      allegroStatus: "CLAIM_SUBMITTED",
      decisionDueDate: "2026-12-28T22:59:00.000Z",
      isFreeReturnAvailable: true,
      note: { text: "Stała klientka", by: "ewa", at: "2026-12-14T08:00:00Z" },
    }),
  );
}

const TEXT = "Dzień dobry, uznajemy reklamację.";
const accept = (
  choices: Partial<ClaimChoices> = {},
  fields: Partial<AcceptClaim> = {},
) =>
  acceptClaim(ANNA, {
    threadId: "issue_c1",
    choices: {
      resolution: "REFUND",
      partialAmount: null,
      returnMethod: "RETURN_NOT_REQUIRED",
      template: "C",
      ...choices,
    },
    text: TEXT,
    label: null,
    proposal: null,
    lastSeenMessageId: "m1",
    ...fields,
  });
const finish = () => finishClaim(ANNA, "issue_c1");
const partial = (partialAmount: number) =>
  accept({ resolution: "PARTIAL_REFUND", partialAmount });

const MESSAGE = "/sale/issues/c1/message";
const DECISION = "/sale/issues/c1/status";
const sent = () => fake.customerService.sent.map(({ path }) => path);
const failing = (path: string, carriedOut: boolean, reply: "lost" | number) => {
  fake.customerService.fault = (request) =>
    request.path === path ? { carriedOut, reply } : undefined;
};
const claim = () => savedThread("issue_c1");

describe("accepting a claim", () => {
  it("without a return sends the message and the decision, and offers the refund of the claimed pieces", async () => {
    expect(await accept()).toEqual({
      status: "ACCEPTED",
      sentAt: "2026-12-14T09:21:00.000Z",
      // One of two bought pieces.
      refund: {
        status: "TO_DO",
        amount: 10000,
        href: `/admin-panel/orders/allegro/send-refund/${orderId}`,
      },
      warnings: [],
    });
    expect(fake.customerService.sent).toEqual([
      {
        path: MESSAGE,
        body: { type: "RETURN_NOT_REQUIRED", text: TEXT, attachments: [] },
      },
      { path: DECISION, body: { status: "ACCEPTED_REFUND", message: TEXT } },
    ]);
    expect(await claim()).toMatchObject({
      allegroStatus: "CLAIM_ACCEPTED",
      state: "TO_REPLY",
      claimProgress: {
        resolution: "REFUND",
        messageId: "ours-1",
        decidedAt: "2026-12-14T09:21:00.000Z",
      },
    });
    await expect(accept()).rejects.toMatchObject({ code: "CONFLICT" });
    expect(sent()).toHaveLength(2);
  });

  // K10
  it("with a return sends only the request and reminds 2 working days before the due date", async () => {
    const label = new File(["%PDF-1.4"], "etykieta.pdf", {
      type: "application/pdf",
    });
    expect(
      await accept({ returnMethod: "RETURN_REQUIRED_SELLER_LABEL" }, { label }),
    ).toMatchObject({
      status: "RETURN_REQUESTED",
      reminderDay: "2026-12-22",
      isTooLate: false,
    });
    expect(fake.customerService.sent).toEqual([
      {
        path: MESSAGE,
        body: {
          type: "RETURN_REQUIRED_SELLER_LABEL",
          text: TEXT,
          attachments: [{ id: "file-1" }],
        },
      },
    ]);
    expect(await claim()).toMatchObject({
      state: "REMINDER",
      reminderAt: "2026-12-22T06:00:00.000Z",
      note: {
        text: "Decyzja po otrzymaniu butów, termin 28.12.\nStała klientka",
      },
      claimProgress: { resolution: "REFUND", decidedAt: null },
    });

    // The shoes came: only the decision, with another solution than planned.
    expect(
      await accept(
        { resolution: "EXCHANGE", returnMethod: null },
        { lastSeenMessageId: "ours-1" },
      ),
    ).toMatchObject({ status: "ACCEPTED", refund: { status: "NOT_NEEDED" } });
    expect(sent()).toEqual([MESSAGE, DECISION]);
    expect((await claim()).claimProgress).toMatchObject({
      resolution: "EXCHANGE",
      returnMethod: "RETURN_REQUIRED_SELLER_LABEL",
      messageId: "ours-1",
      decidedAt: "2026-12-14T09:21:00.000Z",
    });
  });

  it("after a return asked for in Sales Center keeps the solution and the amount, without a method", async () => {
    await newClaim({}, { returnRequired: true });
    expect(
      await accept({
        resolution: "PARTIAL_REFUND",
        partialAmount: 3000,
        returnMethod: null,
      }),
    ).toMatchObject({
      status: "ACCEPTED",
      refund: { status: "TO_DO", amount: 3000 },
    });
    expect(sent()).toEqual([DECISION]);
    expect((await claim()).claimProgress).toEqual({
      resolution: "PARTIAL_REFUND",
      partialAmount: 3000,
      returnMethod: null,
      messageId: null,
      decidedAt: "2026-12-14T09:21:00.000Z",
    });
  });

  // K10
  it("a due date too close for a return gives a reminder today", async () => {
    await newClaim({ decisionDueDate: "2026-12-16T22:59:00.000Z" });
    expect(
      await accept({ returnMethod: "RETURN_ALLEGRO_FREE_RETURN" }),
    ).toMatchObject({ reminderDay: "2026-12-14", isTooLate: true });
    expect((await claim()).reminderAt).toBe("2026-12-14T06:00:00.000Z");
  });

  // K3, K11, K12, K18
  it("refuses what the claim does not allow before anything leaves", async () => {
    await expect(partial(10001)).rejects.toMatchObject({
      code: "INVALID",
      message: expect.stringContaining("100,00 zł"),
    });
    await expect(accept({ returnMethod: null })).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(
      accept({}, { text: "Zwrot {kwota_czesciowa}." }),
    ).rejects.toMatchObject({ code: "INVALID" });
    await expect(finishClaim(SYSTEM, "issue_c1")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await newClaim({}, { isFreeReturnAvailable: false });
    await expect(
      accept({ returnMethod: "RETURN_ALLEGRO_FREE_RETURN" }),
    ).rejects.toMatchObject({ code: "INVALID" });
    // The number of claimed pieces is unknown, so the limit is too.
    await newClaim({ offer: { id: OFFER_ID } });
    await expect(partial(100)).rejects.toMatchObject({ code: "INVALID" });
    expect(sent()).toEqual([]);
    await newClaim();
    expect((await partial(10000)).status).toBe("ACCEPTED");
  });

  // K9
  it("a decision that failed waits as „Dokończ” with what was chosen, and is sent once", async () => {
    failing(DECISION, false, 503);
    expect(await partial(4550)).toMatchObject({ status: "UNFINISHED" });
    expect(await claim()).toMatchObject({
      allegroStatus: "CLAIM_SUBMITTED",
      state: "TO_REPLY",
      claimProgress: {
        resolution: "PARTIAL_REFUND",
        partialAmount: 4550,
        messageId: "ours-1",
        decidedAt: null,
      },
    });
    await expect(partial(100)).rejects.toMatchObject({ code: "CONFLICT" });

    fake.customerService.fault = () => undefined;
    expect(await finish()).toMatchObject({
      status: "ACCEPTED",
      refund: { status: "TO_DO", amount: 4550 },
    });
    expect(fake.customerService.sent.at(-1)).toEqual({
      path: DECISION,
      body: {
        status: "ACCEPTED_PARTIAL_REFUND",
        message: TEXT,
        partialRefund: { amount: "45.50", currency: "PLN" },
      },
    });
    expect(sent()).toEqual([MESSAGE, DECISION]);
    await expect(finish()).rejects.toMatchObject({ code: "CONFLICT" });
  });

  // K9
  it("a lost answer never repeats the message or the decision", async () => {
    failing(MESSAGE, true, "lost");
    expect((await accept()).status).toBe("ACCEPTED");
    expect(sent()).toEqual([MESSAGE, DECISION]);

    await newClaim();
    fake.customerService.sent.length = 0;
    failing(DECISION, true, "lost");
    expect((await accept()).status).toBe("ACCEPTED");
    expect(sent()).toEqual([MESSAGE, DECISION]);

    // Nobody can check the decision: "Dokończ" reads the status first.
    await newClaim();
    fake.customerService.sent.length = 0;
    let isDecided = false;
    fake.customerService.fault = ({ path }) => {
      if (path === DECISION) isDecided = true;
      return isDecided
        ? { carriedOut: path === DECISION, reply: 502 }
        : undefined;
    };
    expect(await accept()).toMatchObject({
      status: "UNFINISHED",
      reason: expect.stringContaining("Sprawdź w Allegro"),
    });
    fake.customerService.fault = () => undefined;
    expect((await finish()).status).toBe("ACCEPTED");
    expect(sent()).toEqual([MESSAGE, DECISION]);
  });

  // K9
  it("when the choices cannot be saved no decision leaves, and the same click goes on from there", async () => {
    // The thread disappears in the moment between the message and the save.
    const thread = await claim();
    let isSent = false;
    fake.customerService.before = async ({ path }) => {
      if (isSent || path !== MESSAGE) return;
      isSent = true;
      await adminDB.doc("customerThreads/issue_c1").delete();
    };
    await expect(accept()).rejects.toMatchObject({ code: "EXTERNAL" });
    expect(sent()).toEqual([MESSAGE]);
    await seedThread("issue_c1", thread);
    expect((await accept()).status).toBe("ACCEPTED");
    expect(sent()).toEqual([MESSAGE, DECISION]);
  });

  // K9
  it("after a message whose save was lost, a new click sends no second message, only the decision", async () => {
    const thread = await claim();
    let isSent = false;
    fake.customerService.before = async ({ path }) => {
      if (isSent || path !== MESSAGE) return;
      isSent = true;
      await adminDB.doc("customerThreads/issue_c1").delete();
    };
    await expect(accept()).rejects.toMatchObject({ code: "EXTERNAL" });
    await seedThread("issue_c1", thread);
    // The page shows our message now, so the next try starts after it.
    const after = { lastSeenMessageId: "ours-1" };
    await expect(
      accept({ returnMethod: "RETURN_REQUIRED_CUSTOM" }, after),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(accept({}, after)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(sent()).toEqual([MESSAGE]);
    expect((await accept({ returnMethod: null }, after)).status).toBe(
      "ACCEPTED",
    );
    expect(sent()).toEqual([MESSAGE, DECISION]);
  });

  // K14, K24
  it("a proposal made for other choices counts as a text written by hand", async () => {
    const ref = { source: "ISSUES", allegroId: "c1" } as const;
    const choices: ClaimChoices = {
      resolution: "REFUND",
      partialAmount: null,
      returnMethod: "RETURN_NOT_REQUIRED",
      template: "C",
    };
    const other = claimSubjectKey(ref, { ...choices, resolution: "EXCHANGE" });
    await accept({}, { proposal: { subjectKey: other, n: 1, edited: false } });
    const log = (await adminDB.collection("replyLog").get()).docs.map((doc) =>
      doc.data(),
    );
    expect(log).toEqual([
      expect.objectContaining({ templateId: "C", result: "MANUAL" }),
    ]);
    // A proposal of these choices would be accepted, and this one does not exist.
    expect(logs.join("\n")).not.toContain("markProposalAccepted");

    await newClaim();
    await accept(
      {},
      {
        proposal: {
          subjectKey: claimSubjectKey(ref, choices),
          n: 1,
          edited: false,
        },
      },
    );
    expect(logs.join("\n")).toContain("markProposalAccepted");
  });

  // K10
  it("a message of the buyer during the request keeps the reminder for after our reply", async () => {
    fake.customerService.before = async ({ path }) => {
      if (path !== MESSAGE) return;
      fake.customerService.before = null;
      // The sync saw a message of the buyer that came a moment after ours.
      fake.customerService.issues
        .get("c1")
        ?.chat.push(message("buyer", "m2", "2026-12-14T09:21:30Z"));
      await adminDB.doc("customerThreads/issue_c1").update({
        lastMessageId: "m2",
        lastMessageAt: "2026-12-14T09:21:30.000Z",
        lastMessageFrom: "BUYER",
      });
    };
    expect(
      await accept({ returnMethod: "RETURN_ALLEGRO_FREE_RETURN" }),
    ).toMatchObject({ status: "RETURN_REQUESTED", reminderDay: "2026-12-22" });
    expect(await claim()).toMatchObject({
      state: "TO_REPLY",
      lastMessageId: "m2",
      claimProgress: { returnMethod: "RETURN_ALLEGRO_FREE_RETURN" },
    });

    vi.setSystemTime(new Date("2026-12-14T09:40:00Z"));
    await sendMessage(ANNA, {
      threadId: "issue_c1",
      kind: "REPLY",
      text: "Etykieta jest w szczegółach reklamacji.",
      attachments: [],
      proposal: null,
      lastSeenMessageId: "m2",
    });
    expect(await claim()).toMatchObject({
      state: "REMINDER",
      reminderAt: "2026-12-22T06:00:00.000Z",
    });
  });

  it("a cash-on-delivery order is refunded by a transfer", async () => {
    await adminDB.doc(`orders/${orderId}`).update({
      "allegroPayment.type": "CASH_ON_DELIVERY",
    });
    expect(await accept()).toMatchObject({
      status: "ACCEPTED",
      refund: { status: "BY_TRANSFER", amount: 10000 },
    });
  });

  it("two people at once accept a claim once", async () => {
    const results = await Promise.allSettled([accept(), accept()]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(
      1,
    );
    expect(sent()).toEqual([MESSAGE, DECISION]);
  });
});
