import { beforeEach, expect } from "vitest";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { wipeAll } from "../../support/firebase";
import type { RouteResult } from "../../support/route";

const addressWithApartment = {
  city: "Warszawa",
  postalCode: "00-001",
  street: "Testowa",
  buildingNumber: "1",
  apartmentNumber: "2",
};

/** A cash-on-delivery cart for one offer. The address has an apartment number: without it the order write fails (B27). */
export function codFrontendOrder(
  offerId: string,
  item: { price?: number; size?: string; quantity?: number } = {},
) {
  return buildFrontendOrder({
    checkoutData: { paymentMethod: "COD", address: addressWithApartment },
    items: [
      {
        offerId,
        price: item.price ?? 199,
        size: item.size ?? "38",
        quantity: item.quantity ?? 1,
      },
    ],
  });
}

/** The tests in a file share the emulator (setup wipes once per file), so these files wipe before every test. */
export function isolateTests(): void {
  beforeEach(async () => {
    await wipeAll();
  });
}

/** A client refusal: 400 or 409 with a non-empty message, not a 500. */
export async function expectClientRefusal(res: RouteResult): Promise<void> {
  const text = await res.text();
  let message = text;
  try {
    const parsed = JSON.parse(text) as { message?: unknown };
    if (typeof parsed.message === "string") message = parsed.message;
  } catch {
    // a non-JSON body can be the message too
  }
  expect([400, 409]).toContain(res.status);
  expect(message.trim().length).toBeGreaterThan(0);
}
