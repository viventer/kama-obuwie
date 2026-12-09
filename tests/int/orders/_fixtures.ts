import { beforeEach } from "vitest";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { wipeAll } from "../../support/firebase";
import type { RouteResult } from "../../support/route";

/** Adres z numerem mieszkania. Bez tego pola zapis do Firestore rzuca (undefined) i checkout zwraca 500. */
export const addressWithApartment = {
  city: "Warszawa",
  postalCode: "00-001",
  street: "Testowa",
  buildingNumber: "1",
  apartmentNumber: "2",
};

export function codFrontendOrder(
  offerId: string,
  item: { price?: number; size?: string; quantity?: number } = {},
  address: typeof addressWithApartment | Omit<typeof addressWithApartment, "apartmentNumber"> = addressWithApartment,
) {
  return buildFrontendOrder({
    checkoutData: { paymentMethod: "COD", address },
    items: [{ offerId, price: item.price ?? 199, size: item.size ?? "38", quantity: item.quantity ?? 1 }],
  });
}

/** Plik testowy dzieli emulator (czyszczenie setupu jest raz na plik). */
export function isolateTests(): void {
  beforeEach(async () => {
    await wipeAll();
  });
}

/** Odmowa dla klienta: 400 lub 409 i niepusty komunikat, nie 500. */
export async function expectClientRefusal(res: RouteResult): Promise<void> {
  const { expect } = await import("vitest");
  const text = await res.text();
  let message = text;
  try {
    const parsed = JSON.parse(text) as { message?: unknown };
    if (typeof parsed.message === "string") message = parsed.message;
  } catch {
    // ciało nie-JSON też może być komunikatem
  }
  expect([400, 409]).toContain(res.status);
  expect(message.trim().length).toBeGreaterThan(0);
}
