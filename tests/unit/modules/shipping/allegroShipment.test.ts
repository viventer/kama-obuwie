import { expect, it } from "vitest";
import { buildAllegroShipment } from "@/modules/shipping/server/payloads";
import { buildOrder } from "../../../fixtures/order";

it("an Allegro cash-on-delivery parcel collects the whole order and is insured for the goods", () => {
  const { delivery, ...order } = buildOrder("COD", {
    salesChannel: "AL1",
    allegroId: "allegro-order",
    allegroPayment: {
      id: "payment",
      type: "CASH_ON_DELIVERY",
      finishedAt: null,
      paidAmount: null,
    },
    summary: { totalToPay: { amount: "214.99", currency: "PLN" } },
  });
  if (!delivery) throw new Error("The fixture has no delivery");

  const shipment = buildAllegroShipment(
    {
      ...order,
      id: "order",
      delivery: {
        ...delivery,
        allegroMethod: { id: "method", name: "Kurier" },
        cost: { amount: "14.99", currency: "PLN" },
      },
    },
    { carrierId: "DPD", cashOnDelivery: { forceRequireIban: true } },
    {
      orderId: "order",
      reference: "ZAM-TEST",
      textOnLabel: "ZAM-TEST",
      receiver: { street: "Testowa 1", city: "Warszawa", postalCode: "00-001" },
      size: { lengthCm: 64, widthCm: 38, heightCm: 19, weightKg: 1 },
    },
  );

  expect(shipment).toMatchObject({
    deliveryMethodId: "method",
    insurance: { amount: "200.00", currency: "PLN" },
    cashOnDelivery: {
      amount: "214.99",
      currency: "PLN",
      iban: expect.stringMatching(/^PL/),
    },
  });
});
