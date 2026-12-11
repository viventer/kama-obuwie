import type { z } from "zod";
import {
  OrderSchema,
  type PaymentType,
} from "@/firebase/schemas/ordersSchemas";
import { nextId, parseFixture } from "./build";

export type OrderOverrides = Partial<z.input<typeof OrderSchema>>;

const price = (amount: string) => ({ amount, currency: "PLN" as const });

/** DTC order. COD starts as NEW; P24 as UNPAID with an INITIATED transaction (amount in grosze). */
export function buildOrder(
  paymentType: Extract<PaymentType, "COD" | "P24"> = "COD",
  overrides: OrderOverrides = {},
) {
  const sessionId = nextId("p24-session");
  const isP24 = paymentType === "P24";
  return parseFixture("order", OrderSchema, {
    number: nextId("ZAM"),
    allegroId: null,
    messageToSeller: null,
    buyer: {
      email: "jan@test.local",
      firstName: "Jan",
      lastName: "Kowalski",
      phoneNumber: "600100200",
      companyName: null,
      guest: true,
      preferences: { language: "pl" },
    },
    paymentType,
    fulfillment: { status: isP24 ? "UNPAID" : "NEW" },
    delivery: {
      address: {
        firstName: "Jan",
        lastName: "Kowalski",
        street: "Testowa",
        buildingNumber: "1",
        city: "Warszawa",
        zipCode: "00-001",
        countryCode: "PL",
        companyName: null,
        phoneNumber: "600100200",
      },
      method: "courier",
      pickupPoint: null,
      cost: price("0.00"),
      smart: null,
      calculatedNumberOfPackages: 1,
    },
    invoice: null,
    lineItems: [
      {
        id: nextId("line"),
        offer: {
          thumbnail: "https://example.invalid/t.jpg",
          id: "offer-1",
          allegroId: null,
          name: "Sneakersy Marka czarne",
          signature: "Marka MC-001 czarny",
          size: "38",
          SKU: null,
        },
        quantity: 1,
        price: price("199.00"),
        reconcilation: null,
        discount: null,
      },
    ],
    summary: { totalToPay: price("199.00") },
    ...(isP24 && {
      P24Transactions: [{ sessionId, amount: 19900, status: "INITIATED" }],
      P24SessionIds: [sessionId],
    }),
    updatedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    salesChannel: "DTC",
    ...overrides,
  });
}
