import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { readOrder, seedDtcOffer } from "../../drivers/orders";
import {
  notification,
  postP24Register,
  postP24Status,
} from "../../drivers/p24";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { asAnonymous } from "../../support/session";
import { isolateTests } from "../orders/_fixtures";

isolateTests();

// Resend reads RESEND_BASE_URL when its module loads, so the stand-in has to run before the app is imported.
const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(() => fake.reset());

it("a P24 purchase below the free-delivery threshold pays for delivery, is registered and verified for the same amount and becomes NEW", async () => {
  const { id: offerId } = await seedDtcOffer({
    sellingPrices: { DTC: "49.00" },
  });

  const placed = await asAnonymous(() =>
    placeOrder(
      buildFrontendOrder({
        checkoutData: { paymentMethod: "BLIK" },
        items: [{ offerId, price: 49 }],
      }),
    ),
  );
  expect(placed.status).toBe(201);
  const { id } = await placed.json<{ id: string }>();
  const unpaid = await readOrder(id);
  expect(unpaid?.fulfillment?.status).toBe("UNPAID");
  expect(unpaid?.delivery?.cost?.amount).toBe("9.99");
  expect(unpaid?.summary.totalToPay.amount).toBe("58.99");

  expect((await postP24Register({ orderId: id })).status).toBe(200);
  const registered = await readOrder(id);
  const sessionId = registered?.P24Transactions?.[0]?.sessionId ?? "";
  expect(registered?.P24Transactions).toEqual([
    { sessionId, amount: 5899, status: "INITIATED" },
  ]);

  expect((await postP24Status(notification(sessionId, 5899))).status).toBe(200);

  const paid = await readOrder(id);
  expect(paid?.fulfillment?.status).toBe("NEW");
  expect(paid?.P24Transactions?.[0]).toMatchObject({ status: "COMPLETED" });
  expect(
    fake.requests
      .filter((r) => r.url.startsWith("/transaction/"))
      .map((r) => [r.url, r.body.amount]),
  ).toEqual([
    ["/transaction/register", 5899],
    ["/transaction/verify", 5899],
  ]);
});
