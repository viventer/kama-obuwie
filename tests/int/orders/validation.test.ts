import { describe } from "vitest";
import { placeOrder } from "../../drivers/checkout";
import { seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import { codFrontendOrder, expectClientRefusal, isolateTests } from "./_fixtures";

isolateTests();

async function postCart(offerId: string, item: { size?: string; quantity?: number }) {
  return asAnonymous(() => placeOrder(codFrontendOrder(offerId, item)));
}

describe("odmowa checkoutu przy złej ofercie", () => {
  knownBug("B3", "nieistniejąca oferta kończy się odmową 400 lub 409 z komunikatem dla klienta", async () => {
    await expectClientRefusal(await postCart("brak-takiej-oferty", {}));
  });

  knownBug("B3", "oferta bez SKU kończy się odmową 400 lub 409 z komunikatem dla klienta", async () => {
    const { id } = await seedDtcOffer({ SKU: undefined });
    await expectClientRefusal(await postCart(id, {}));
  });

  knownBug("B3", "brak stanu rozmiaru kończy się odmową 400 lub 409 z komunikatem dla klienta", async () => {
    const empty = await seedDtcOffer({ availability: { "38": { value: "0" } } });
    await expectClientRefusal(await postCart(empty.id, { quantity: 1 }));
  });

  knownBug("B3", "rozmiar nieobecny w ofercie kończy się odmową 400 lub 409 z komunikatem dla klienta", async () => {
    const missingSize = await seedDtcOffer();
    await expectClientRefusal(await postCart(missingSize.id, { size: "99" }));
  });
});
