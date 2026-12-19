import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as returnsJob } from "@/app/api/jobs/returns-refresh/route";
import type { StoredStoreReturn } from "@/modules/returns/schemas";
import { requireReturn } from "@/modules/returns/server/return-document";
import { runReturnsJob } from "@/modules/returns/server/service";
import { readItems } from "@/server/background-actions/store";
import { fake } from "../../drivers/fakeServices";
import { connectFakeInpostGlobal } from "../../drivers/returns";
import { buildMockupReturns } from "../../fixtures/returns";
import { isolateTests } from "../../support/intTests";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis } from "../../support/redis";
import { callRouteWithRequest, type RouteHandler } from "../../support/route";
import { daysAgo, seedReturn, setEvents, spyOnLogs, system } from "./parcels";

isolateTests();

let logged: () => string;
beforeEach(async () => {
  await flushRedis();
  connectFakeInpostGlobal();
  logged = spyOnLogs();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * The job, as the owner of the other steps sees it. Until the refund checks of F8 Z2 are merged, `checkPendingRefunds`
 * says "Not implemented" after the other steps ran: that one failure is ignored here. Delete this wrapper then.
 */
async function runJob(): Promise<void> {
  await runReturnsJob(system).catch((error: unknown) => {
    if (
      !(error instanceof Error) ||
      !error.message.includes("Not implemented: returns.checkPendingRefunds")
    ) {
      throw error;
    }
  });
}

const ACCOUNT = "46999900000000123456789012";

/** The refund of the mockup return U2LDW67, cash on delivery. */
const PAID_BACK = (() => {
  const found = buildMockupReturns().returns.find(
    ({ orderNumber }) => orderNumber === "U2LDW67",
  );
  if (!found?.refund) throw new Error("No refund in the mockup");
  return found.refund;
})();

describe("expiry of codes", () => {
  it("closes a code two days after its last day, by the newest code, and only when the parcel was not sent", async () => {
    // expiresIn: days from now, negative when the code has run out.
    const waits = await seedReturn("R3VNC84", {
      id: "waits",
      parcels: [{ trackingNumber: "T-WAITS", expiresIn: -1 }],
    });
    const over = await seedReturn("R3VNC84", {
      id: "over",
      parcels: [{ trackingNumber: "T-OVER", expiresIn: -3 }],
    });
    const renewed = await seedReturn("R3VNC84", {
      id: "renewed",
      parcels: [
        { trackingNumber: "T-OLD", expiresIn: -20 },
        { trackingNumber: "T-NEW", expiresIn: 5 },
      ],
    });
    const sentOnTheLastDay = await seedReturn("R3VNC84", {
      id: "last-day",
      parcels: [{ trackingNumber: "T-LAST", expiresIn: -3 }],
    });
    setEvents("T-LAST", ["FMD.1001", 4]);

    await runJob();
    const status = async (storeReturn: StoredStoreReturn) =>
      (await requireReturn(storeReturn.id)).status;
    expect(await status(waits)).toBe("CREATED");
    expect(await status(over)).toBe("EXPIRED");
    expect(await status(renewed)).toBe("CREATED");
    // InPost reported the parcel late: it counts as sent, and the code does not expire.
    expect(await status(sentOnTheLastDay)).toBe("SENT");
    expect((await requireReturn(over.id)).history.at(-1)).toMatchObject({
      by: { kind: "SYSTEM" },
      text: "Kod nadania wygasł.",
    });
  });

  it("does not close a code when InPost cannot be read, and the other steps still run", async () => {
    const over = await seedReturn("R3VNC84", {
      id: "over",
      parcels: [{ trackingNumber: "T-OVER", expiresIn: -3 }],
    });
    const done = await seedReturn("U2LDW67", {
      id: "paid-back",
      refund: { ...PAID_BACK, refundedAt: daysAgo(40) },
    });
    fake.inpostGlobal.mode.tracking = "down";

    await expect(runReturnsJob(system)).rejects.toMatchObject({
      code: "EXTERNAL",
    });
    expect((await requireReturn(over.id)).status).toBe("CREATED");
    // The account of a refund that is over goes anyway.
    expect((await requireReturn(done.id)).bankAccount).toBeUndefined();
  });

  it("neither asks InPost nor expires anything without the keys", async () => {
    const over = await seedReturn("R3VNC84", {
      id: "over",
      parcels: [{ trackingNumber: "T-OVER", expiresIn: -3 }],
    });
    vi.unstubAllEnvs();
    await runJob();
    expect((await requireReturn(over.id)).status).toBe("CREATED");
  });
});

describe("account numbers", () => {
  it("deletes an account number 30 days after the refund, the rejection or the expiry, and never while the return is open", async () => {
    const bankAccount = { number: ACCOUNT, owner: "Jan Bielak" };
    const paidBack = { refund: PAID_BACK };
    const at = (days: number) => daysAgo(days);
    /** [id, fields, is the number deleted] */
    const cases: [string, Partial<StoredStoreReturn>, boolean][] = [
      [
        "refunded-31",
        {
          status: "DONE",
          refund: { ...paidBack.refund, refundedAt: at(31) },
          statusChangedAt: at(1),
        },
        true,
      ],
      [
        "refunded-29",
        {
          status: "DONE",
          refund: { ...paidBack.refund, refundedAt: at(29) },
          statusChangedAt: at(40),
        },
        false,
      ],
      ["rejected-31", { status: "REJECTED", statusChangedAt: at(31) }, true],
      ["rejected-29", { status: "REJECTED", statusChangedAt: at(29) }, false],
      ["expired-31", { status: "EXPIRED", statusChangedAt: at(31) }, true],
      ["expired-29", { status: "EXPIRED", statusChangedAt: at(29) }, false],
      // Open returns keep it, however old they are.
      ["created", { status: "CREATED", statusChangedAt: at(90) }, false],
      ["sent", { status: "SENT", statusChangedAt: at(90) }, false],
      ["delivered", { status: "DELIVERED", statusChangedAt: at(90) }, false],
      ["held", { status: "HELD", statusChangedAt: at(90) }, false],
      [
        "pending",
        {
          status: "REFUND_PENDING",
          statusChangedAt: at(90),
          refund: {
            ...paidBack.refund,
            status: "PENDING",
            refundedAt: undefined,
          },
        },
        false,
      ],
      [
        "unknown",
        {
          status: "NEEDS_CHECK",
          problem: "REFUND_UNKNOWN",
          statusChangedAt: at(90),
          refund: {
            ...paidBack.refund,
            status: "UNKNOWN",
            refundedAt: undefined,
          },
        },
        false,
      ],
    ];
    for (const [id, fields] of cases) {
      await seedReturn("U2LDW67", { id, bankAccount, ...fields });
    }

    // Two returns that never had an account, as every P24 return.
    await seedReturn("K7MPX24", { id: "p24" });
    await runJob();

    for (const [id, , deleted] of cases) {
      const saved = await requireReturn(id);
      expect([id, saved.bankAccount === undefined]).toEqual([id, deleted]);
      if (deleted) {
        expect(saved.history.at(-1)).toMatchObject({
          by: { kind: "SYSTEM" },
          text: "Numer konta usunięty po 30 dniach.",
        });
      }
    }
    // The number is not in the history or in the logs: the history of a deleted one reads like any other.
    for (const [id] of cases) {
      expect(JSON.stringify((await requireReturn(id)).history)).not.toContain(
        ACCOUNT,
      );
    }
    expect(logged()).not.toContain(ACCOUNT);
  });
});

describe("the job route", () => {
  it("reports a failed run to the background actions", async () => {
    await seedReturn("R3VNC84");
    fake.inpostGlobal.mode.tracking = "down";
    const res = await callRouteWithRequest(
      returnsJob as RouteHandler,
      signedQstashRequest("http://localhost:3000/api/jobs/returns-refresh", {}),
    );
    expect(res.status).toBe(500);
    const [item] = await readItems("system:returns-refresh");
    expect(item).toMatchObject({ name: "Statusy zwrotów ze sklepu" });
    // The reason is a message made for the user: no address, no number.
    expect(item?.reason).toContain("InPost");
    expect(item?.reason).not.toMatch(/example\.com|600100/);
  });
});
