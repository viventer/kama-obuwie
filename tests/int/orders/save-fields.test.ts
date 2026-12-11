import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { orderSalesDay, readOrder } from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { isolateTests } from "./_fixtures";

isolateTests();

const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => fake.reset());

const panelUser = { kind: "user", userId: "u1", role: "VERIFIED" } as const;

it("a full refund cancels the order and takes its sale out of the stats, without an e-mail", async () => {
  const { saveRefund } = await import("@/modules/orders/server/service");
  const order = buildOrder("COD");
  const id = await seedOrder(order);
  const day = orderSalesDay(order.createdAt)!;

  await saveRefund(panelUser, id, { type: "PARTIAL", reason: "REFUND" });
  expect((await readOrder(id))?.fulfillment?.status).toBe("NEW");
  expect(await readDtcSalesDay(day)).toMatchObject({
    revenue: 19900,
    orders: 1,
  });

  await saveRefund(
    panelUser,
    id,
    { type: "FULL", reason: "REFUND", sellerComment: undefined },
    { cancelOrder: true },
  );
  const saved = await readOrder(id);
  expect(saved).toMatchObject({
    refund: { type: "FULL" },
    fulfillment: { status: "CANCELLED" },
  });
  expect(saved?.statusChangedAt).toBeTruthy();
  expect(await readDtcSalesDay(day)).toMatchObject({ revenue: 0, orders: 0 });
  expect(fake.subjects).toEqual([]);
});

it("a shipment is saved without touching the status; an unverified caller is refused", async () => {
  const { saveShipment } = await import("@/modules/orders/server/service");
  const id = await seedOrder(buildOrder("COD"));
  const shipment = {
    isCreated: true,
    isPickupOrdered: false,
    isPickupAvailable: false,
    parcelNumbers: ["P1"],
    shipmentIds: { P1: "s1" },
    labelFilePath: undefined,
  };

  await expect(
    saveShipment({ ...panelUser, role: "UNVERIFIED" }, id, shipment),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await saveShipment(panelUser, id, shipment);

  const saved = await readOrder(id);
  expect(saved?.shipment).toMatchObject({
    parcelNumbers: ["P1"],
    shipmentIds: { P1: "s1" },
  });
  expect(saved?.fulfillment?.status).toBe("NEW");
  expect(saved?.statusChangedAt).toBeUndefined();
});
