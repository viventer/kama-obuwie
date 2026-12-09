import { describe, expect, it } from "vitest";
import { buildOffer } from "../../fixtures/offer";
import { seedOffer } from "../../fixtures/seed";
import { readOffer, saveAl1OfferSize } from "../../drivers/offers";

describe("zapis oferty AL1", () => {
  it("zapis synchronizacji AL1 zostawia klucze allegroOffersIds.AL2 i cenę AL2", async () => {
    const offerId = "offer-al2";
    await seedOffer(
      buildOffer({
        id: offerId,
        productId: null,
        title: "Oferta z historią AL2",
        SKU: "AB23",
        sellingPrices: { DTC: "199.00", AL1: "219.00", AL2: "180.00" },
        initialSellingPrices: { DTC: "199.00", AL1: "219.00", AL2: "180.00" },
        allegroOffersIds: {
          AL1: { "38": "al1-38" },
          AL2: { "38": "al2-38", "41": "al2-41" },
        },
      }),
    );

    await saveAl1OfferSize(offerId, {
      allegroId: "al1-39",
      size: "39",
      SKU: "AB23",
      availability: "1",
    });

    const saved = await readOffer(offerId);
    expect(saved?.allegroOffersIds?.AL2).toEqual({ "38": "al2-38", "41": "al2-41" });
    expect(saved?.allegroOffersIds?.AL1).toMatchObject({ "38": "al1-38", "39": "al1-39" });
    expect(saved?.sellingPrices.AL2).toBe("180.00");
    expect(saved?.sellingPrices.DTC).toBe("199.00");
  });
});
