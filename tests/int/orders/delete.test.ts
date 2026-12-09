import { describe, expect } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { deleteOrder, offerSizeAvailability, readOrder, seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous, asRole } from "../../support/session";
import { codFrontendOrder, isolateTests } from "./_fixtures";

isolateTests();

describe("usuwanie zamówienia", () => {
  knownBug("B1", "usunięcie zamówienia przywraca dostępność oferty", async () => {
    const { id: offerId } = await seedDtcOffer();
    const started = await offerSizeAvailability(offerId, "38");
    if (started !== "2") throw new Error(`precondition: dostępność startowa ${started}`);

    const res = await asAnonymous(() => placeOrder(codFrontendOrder(offerId)));
    const text = await res.text();
    if (res.status !== 201) throw new Error(`precondition: checkout zwrócił ${res.status}: ${text}`);
    const { id } = JSON.parse(text) as { id?: string };
    if (!id) throw new Error("precondition: odpowiedź bez id");

    const afterOrder = await offerSizeAvailability(offerId, "38");
    if (afterOrder !== "1") throw new Error(`precondition: po zamówieniu dostępność ${afterOrder}, oczekiwano 1`);

    const removed = await asRole("ADMIN", () => deleteOrder(id));
    if (removed.status !== 200) {
      throw new Error(`precondition: DELETE zwrócił ${removed.status}: ${await removed.text()}`);
    }
    if (await readOrder(id)) throw new Error("precondition: zamówienie nadal jest w bazie");

    expect(await offerSizeAvailability(offerId, "38")).toBe("2");
  });
});
