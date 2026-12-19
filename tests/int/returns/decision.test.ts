import { beforeEach, expect, it, vi } from "vitest";
import {
  approveReturnAction,
  holdReturnAction,
  rejectReturnAction,
} from "@/modules/returns/actions";
import type { StoreReturn } from "@/modules/returns/schemas";
import { requireReturn } from "@/modules/returns/server/return-document";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import { offerSizeAvailability, readOrder } from "../../drivers/orders";
import { isolateTests } from "../../support/intTests";
import { asRole } from "../../support/session";
import { seedReturns } from "./refund-setup";

isolateTests();

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const decide = {
  hold: (parcelAtHand = false) =>
    asRole("ADMIN", () =>
      holdReturnAction({ returnId: "r1", parcelAtHand, text: "Inne buty" }),
    ),
  reject: (parcelAtHand = false) =>
    asRole("ADMIN", () =>
      rejectReturnAction({
        returnId: "r1",
        parcelAtHand,
        reason: "DAMAGED_OR_WORN",
        message: "Podeszwa jest starta.",
      }),
    ),
  approve: (parcelAtHand = false) =>
    asRole("ADMIN", () =>
      approveReturnAction({
        returnId: "r1",
        parcelAtHand,
        lines: [{ lineItemId: "a", quantity: 1, restock: 1 }],
        amount: 19900,
      }),
    ),
};
const CONFLICT = { error: { code: "CONFLICT" } };

it("a held return can be rejected, with a reason and without a change of money or stock", async () => {
  const { orderId, offers } = await seedReturns({ r1: { a: 1 } });

  expect(await decide.hold()).toMatchObject({ data: { status: "HELD" } });
  expect((await requireReturn("r1")).hold?.text).toBe("Inne buty");
  const results = await Promise.all([decide.reject(), decide.reject()]);

  expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  expect(await requireReturn("r1")).toMatchObject({
    status: "REJECTED",
    rejection: { reason: "DAMAGED_OR_WORN", message: "Podeszwa jest starta." },
  });
  expect(await decide.approve()).toMatchObject(CONFLICT);
  expect((await readOrder(orderId))?.refund).toBeUndefined();
  expect(await offerSizeAvailability(offers.a, "38")).toBe("2");
  expect(fake.p24Refunds.taken.size).toBe(0);
});

it("a held return can be approved", async () => {
  await seedReturns({ r1: { a: 1 } });
  await decide.hold();
  expect(await decide.approve()).toMatchObject({
    data: { status: "REFUND_PENDING" },
  });
  // The money is on its way, so it is too late for another decision.
  expect(await decide.hold()).toMatchObject(CONFLICT);
  expect(await decide.reject()).toMatchObject(CONFLICT);
});

it("before InPost reports the delivery every decision needs the parcel at hand", async () => {
  const states: Partial<StoreReturn>[] = [
    { status: "CREATED" },
    { status: "SENT" },
    { status: "EXPIRED" },
    { status: "NEEDS_CHECK", problem: "NO_CODE" },
  ];
  for (const state of states) {
    for (const [name, run] of Object.entries(decide)) {
      const label = `${name} from ${state.problem ?? state.status}`;
      // Every round is a new order with the same payment.
      fake.p24Refunds.taken.clear();
      await seedReturns({ r1: { a: 1 } }, state);
      expect(await run(false), label).toMatchObject(CONFLICT);
      expect(await run(true), label).toMatchObject({ ok: true });
      expect((await requireReturn("r1")).problem, label).toBeNull();
    }
  }
});

it("a decision stays when its e-mail fails, with a warning and an entry in the history", async () => {
  for (const name of ["hold", "reject"] as const) {
    const { orderId } = await seedReturns({ r1: { a: 1 } });
    // The e-mail needs the order.
    await adminDB.collection("orders").doc(orderId).delete();
    expect(await decide[name](), name).toMatchObject({
      data: { warnings: [expect.stringContaining("nie został wysłany")] },
    });
    const { history, status } = await requireReturn("r1");
    expect(status).toBe(name === "hold" ? "HELD" : "REJECTED");
    expect(history.at(-1)?.text).toContain("nie został wysłany");
  }
});
