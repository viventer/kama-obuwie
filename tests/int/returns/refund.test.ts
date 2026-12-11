import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { refundAllegroPaymentAction } from "@/modules/returns/actions";
import type { RefundAllegroPayment } from "@/modules/returns/schemas";
import {
  connectFakeAllegro,
  offerSizeAvailability,
  readOrder,
  seedDtcOffer,
} from "../../drivers/orders";
import { buildOrder } from "../../fixtures/order";
import { seedOrder } from "../../fixtures/seed";
import { asRole } from "../../support/session";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

// The stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** A paid Allegro order for two pairs of one offer, and the input that refunds both. */
async function seedPaidOrder() {
  await connectFakeAllegro();
  const offer = await seedDtcOffer();
  const order = buildOrder("COD", {
    salesChannel: "AL1",
    allegroId: "allegro-order-1",
    paymentType: "ALLEGRO_ONLINE",
    allegroPayment: {
      id: "payment-1",
      type: "ONLINE",
      finishedAt: "2026-01-01T00:00:00.000Z",
      paidAmount: { amount: "398.00", currency: "PLN" },
    },
  });
  const [line] = order.lineItems;
  line.quantity = 2;
  line.offer = { ...line.offer, id: offer.id, SKU: offer.sku!, size: "38" };
  const orderId = await seedOrder(order);
  const input: RefundAllegroPayment = {
    orderId,
    reason: "REFUND",
    sellerComment: "",
    lineItems: [{ id: line.id, quantity: 2, amount: "398.00" }],
  };
  return { orderId, offerId: offer.id, lineId: line.id, input };
}

const refund = (input: RefundAllegroPayment) =>
  asRole("ADMIN", () => refundAllegroPaymentAction(input));

it("a double click sends the money and returns the stock once", async () => {
  const { orderId, offerId, lineId, input } = await seedPaidOrder();

  const results = await Promise.all([refund(input), refund(input)]);
  results.push(await refund(input));

  expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  expect([...fake.allegroRefunds.values()]).toEqual([
    {
      payment: { id: "payment-1" },
      order: { id: "allegro-order-1" },
      commandId: expect.any(String),
      reason: "REFUND",
      lineItems: [
        {
          id: lineId,
          type: "AMOUNT",
          value: { amount: "398.00", currency: "PLN" },
        },
      ],
    },
  ]);
  expect(await offerSizeAvailability(offerId, "38")).toBe("4");
  const saved = await readOrder(orderId);
  expect(saved?.refund).toMatchObject({
    type: "FULL",
    amount: { amount: "398.00" },
  });
  expect(saved?.fulfillment?.status).toBe("CANCELLED");
});

it("a lost answer leaves the order unmarked and is repeated only as the same command", async () => {
  const { orderId, lineId, input } = await seedPaidOrder();

  fake.mode.allegroRefund = "lost";
  expect(await refund(input)).toMatchObject({ error: { code: "EXTERNAL" } });
  expect((await readOrder(orderId))?.refund).toBeUndefined();

  fake.mode.allegroRefund = "ok";
  const changed = {
    ...input,
    lineItems: [{ id: lineId, quantity: 1, amount: "199.00" }],
  };
  expect(await refund(changed)).toMatchObject({ error: { code: "CONFLICT" } });
  expect(await refund(input)).toMatchObject({ ok: true });
  expect(fake.allegroRefunds.size).toBe(1);
});

it("a refused refund moves nothing and can be corrected", async () => {
  const { orderId, offerId, lineId, input } = await seedPaidOrder();

  fake.mode.allegroRefund = "reject";
  expect(await refund(input)).toMatchObject({ error: { code: "EXTERNAL" } });
  const order = await readOrder(orderId);
  expect(order?.refund).toBeUndefined();
  expect(order?.fulfillment?.status).toBe("NEW");
  expect(await offerSizeAvailability(offerId, "38")).toBe("2");

  fake.mode.allegroRefund = "ok";
  const corrected = {
    ...input,
    lineItems: [{ id: lineId, quantity: 1, amount: "199.00" }],
  };
  expect(await refund(corrected)).toMatchObject({ ok: true });
});

it("the refund stays on the order when Allegro does not take the status", async () => {
  const { orderId, input } = await seedPaidOrder();
  fake.mode.allegro = "down";

  const result = await refund(input);

  expect(result).toMatchObject({
    ok: true,
    data: {
      warnings: [
        "Zwrot został zapisany, ale Allegro nie dostało statusu „anulowane”. Zmień go w panelu Allegro.",
      ],
      documentUrl: expect.any(String),
    },
  });
  const saved = await readOrder(orderId);
  expect(saved?.refund?.type).toBe("FULL");
  expect(saved?.refund?.refundDocument?.filePath).toMatch(
    /^refund-documents\//,
  );
});
