import type { StoreReturn } from "@/modules/returns/schemas";
import { fake } from "../../drivers/fakeServices";
import { seedDtcOffer } from "../../drivers/orders";
import { P24_ORDER_ID } from "../../drivers/p24";
import { buildOrder } from "../../fixtures/order";
import { buildMockupReturns } from "../../fixtures/returns";
import { seedOrder, seedStoreReturn } from "../../fixtures/seed";

export const SESSION = "paid-session";
/** One pair of `a` for 199.00, two of `b` for 100.00 each and the delivery for 9.99. */
export const PAID = 40899;

/**
 * A sent order, paid in P24 or by cash on delivery, and one delivered return for every entry of `returns`: order line to
 * quantity. Both lines have their own offer with 2 pairs on stock.
 */
export async function seedReturns(
  returns: Record<string, Record<string, number>>,
  {
    cashOnDelivery = false,
    ...fields
  }: { cashOnDelivery?: boolean } & Partial<StoreReturn> = {},
) {
  const [offerA, offerB] = await Promise.all([seedDtcOffer(), seedDtcOffer()]);
  const order = buildOrder("COD");
  const [template] = order.lineItems;
  const line = (
    id: string,
    offer: { id: string; sku?: string },
    quantity: number,
    amount: string,
  ) => ({
    ...template,
    id,
    quantity,
    price: { amount, currency: "PLN" as const },
    offer: { ...template.offer, id: offer.id, SKU: offer.sku!, size: "38" },
  });
  const orderId = await seedOrder({
    ...order,
    fulfillment: { status: "SENT" },
    lineItems: [line("a", offerA, 1, "199.00"), line("b", offerB, 2, "100.00")],
    delivery: {
      ...order.delivery!,
      cost: { amount: "9.99", currency: "PLN" },
    },
    summary: { totalToPay: { amount: "408.99", currency: "PLN" } },
    paymentType: cashOnDelivery ? "COD" : "P24",
    ...(!cashOnDelivery && {
      P24Transactions: [
        {
          sessionId: "second-payment",
          amount: PAID,
          status: "COMPLETED",
          isRedundant: true,
        },
        {
          sessionId: SESSION,
          amount: PAID,
          status: "COMPLETED",
          isRedundant: false,
        },
      ],
    }),
  });
  if (!cashOnDelivery) {
    fake.sessions.set(SESSION, {
      status: 2,
      amount: PAID,
      orderId: P24_ORDER_ID,
    });
  }
  const { id: _id, ...delivered } = buildMockupReturns().returns.find(
    ({ status }) => status === "DELIVERED",
  )!;
  for (const [id, quantities] of Object.entries(returns)) {
    await seedStoreReturn(
      JSON.parse(
        JSON.stringify({
          ...delivered,
          id,
          orderId,
          items: Object.entries(quantities).map(([lineItemId, quantity]) => ({
            lineItemId,
            quantity,
            reason: "NONE",
          })),
          ...fields,
        }),
      ),
    );
  }
  return { orderId, offers: { a: offerA.id, b: offerB.id } };
}
