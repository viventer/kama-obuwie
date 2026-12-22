import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AcceptClaim,
  ClaimChoices,
} from "@/modules/customer-service/schemas";
import {
  acceptClaim,
  finishClaim,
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
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T09:21:00Z"));
  await connectFakeAllegro();
  vi.spyOn(console, "error").mockImplementation(() => {});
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

  it("two people at once accept a claim once", async () => {
    const results = await Promise.allSettled([accept(), accept()]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(
      1,
    );
    expect(sent()).toEqual([MESSAGE, DECISION]);
  });
});
