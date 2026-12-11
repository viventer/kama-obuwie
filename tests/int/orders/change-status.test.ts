import { afterAll, beforeEach, expect, it, vi } from "vitest";
import {
  changeStatusAsAdmin,
  connectFakeAllegro,
  orderSalesDay,
  readOrder,
} from "../../drivers/orders";
import { readDtcSalesDay } from "../../drivers/stats";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { isolateTests } from "./_fixtures";

isolateTests();

// Resend reads RESEND_BASE_URL when its module loads, so the stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => {
  fake.reset();
  vi.restoreAllMocks();
});

const ALLEGRO_ID = "allegro-order-1";

async function seedAllegroOrder(): Promise<string> {
  await connectFakeAllegro();
  return seedOrder(
    buildOrder("COD", {
      number: "ZAM1",
      salesChannel: "AL1",
      allegroId: ALLEGRO_ID,
    }),
  );
}

it("a cancelled order is saved, the customer gets an e-mail and Allegro the status", async () => {
  const id = await seedAllegroOrder();

  const result = await changeStatusAsAdmin({
    orderId: id,
    status: "CANCELLED",
  });

  expect(result).toMatchObject({
    ok: true,
    data: { warnings: [], order: { id, allegroId: ALLEGRO_ID } },
  });
  const saved = await readOrder(id);
  expect(saved?.fulfillment?.status).toBe("CANCELLED");
  expect(saved?.statusChangedAt).toBeTruthy();
  expect(fake.subjects).toEqual(["Twoje zamówienie #ZAM1 zostało anulowane"]);
  expect(fake.allegroStatuses.get(ALLEGRO_ID)).toBe("CANCELLED");
});

it("a store order sends no e-mail while it is processed and leaves the sales stats when cancelled", async () => {
  const order = buildOrder("COD");
  const id = await seedOrder(order);
  const day = orderSalesDay(order.createdAt)!;

  await changeStatusAsAdmin({ orderId: id, status: "PROCESSING" });
  expect(fake.subjects).toEqual([]);
  expect(await readDtcSalesDay(day)).toMatchObject({
    revenue: 19900,
    orders: 1,
  });

  await changeStatusAsAdmin({ orderId: id, status: "CANCELLED" });
  expect(await readDtcSalesDay(day)).toMatchObject({ revenue: 0, orders: 0 });
  expect(fake.allegroStatuses.size).toBe(0);
});

it("a failed e-mail still updates Allegro and returns a warning", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.mode.emails = "down";
  const id = await seedAllegroOrder();

  const result = await changeStatusAsAdmin({ orderId: id, status: "SENT" });

  expect(result).toMatchObject({
    ok: true,
    data: {
      warnings: [
        "Status został zapisany, ale e-mail do klienta nie został wysłany.",
      ],
    },
  });
  expect(fake.allegroStatuses.get(ALLEGRO_ID)).toBe("SENT");
  expect((await readOrder(id))?.fulfillment?.status).toBe("SENT");
});

it("a failed Allegro call keeps the status, returns a warning and logs no token or response", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  fake.mode.allegro = "down";
  const id = await seedAllegroOrder();

  const result = await changeStatusAsAdmin({ orderId: id, status: "SENT" });

  expect(result).toMatchObject({
    ok: true,
    data: {
      warnings: [
        "Status został zapisany, ale Allegro nie dostało nowego statusu. Zmień go w panelu Allegro.",
      ],
    },
  });
  expect((await readOrder(id))?.fulfillment?.status).toBe("SENT");
  const logged = JSON.stringify(error.mock.calls);
  expect(logged).toContain(id);
  expect(logged).not.toMatch(/fixture-access-token|allegro-response-body/);
});

it("invalid input and a missing order are refused with their codes", async () => {
  const id = await seedOrder(buildOrder("COD"));

  expect(
    await changeStatusAsAdmin({
      orderId: id,
      status: "RETURNED" as "SENT",
    }),
  ).toMatchObject({ ok: false, error: { code: "INVALID" } });
  expect(
    await changeStatusAsAdmin({ orderId: "missing", status: "SENT" }),
  ).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  expect((await readOrder(id))?.fulfillment?.status).toBe("NEW");
});

it("an old order without newer fields still changes status and its drift is logged once, without values", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { paymentType: _missing, ...old } = buildOrder("COD");
  const first = await seedOrder(old as typeof old & { paymentType: "COD" });
  const second = await seedOrder(old as typeof old & { paymentType: "COD" });

  for (const orderId of [first, second])
    expect(
      await changeStatusAsAdmin({ orderId, status: "PROCESSING" }),
    ).toMatchObject({ ok: true, data: { warnings: [] } });

  expect(warn.mock.calls).toEqual([
    ["Document does not match its schema, orders: paymentType"],
  ]);
});
