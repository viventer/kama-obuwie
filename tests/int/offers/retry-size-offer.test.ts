import { beforeEach, expect, it, vi } from "vitest";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { retrySizeOfferAction } from "@/modules/offers/actions";
import type { OfferWithId } from "@/modules/offers/schemas";
import { fake } from "../../drivers/fakeServices";
import { readStored } from "../../drivers/offers";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import {
  seedCategory,
  seedOffer,
  seedProduct,
  seedSizingTable,
} from "../../fixtures/seed";
import { wipeAll } from "../../support/firebase";
import { asRole } from "../../support/session";

// "Ponów" next to a size without an Allegro offer on the offer list (spec §4, criterion K28).

beforeEach(async () => {
  await wipeAll();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
});

const retry = (offerId: string, size: string) =>
  asRole("VERIFIED", () => retrySizeOfferAction({ offerId, size }));
const creations = () =>
  fake.requests.filter(
    ({ method, url }) => method === "POST" && url === "/sale/product-offers",
  ).length;

/** A model whose publication created nothing: it is not in the shop yet. */
async function seedUnpublished(offersIds?: Record<string, string>) {
  const productId = await seedProduct(
    buildProduct({
      creationStage: offersIds ? "done" : "postOffer",
      ...(offersIds ? { offersIds } : {}),
      categoryId: await seedCategory(buildCategory()),
      sizingTableId: await seedSizingTable(buildSizingTable()),
      responsibleProducer: { AL1: "Producent" },
      editedPhotos: [{ colorVariantName: "czarny", filePath: "photo.jpg" }],
    }),
  );
  const offerId = await seedOffer(
    buildOffer({
      productId,
      SKU: "AB2C",
      availability: { "38": { value: "2" }, "39": { value: "0" } },
      sellingPrices: { DTC: "199.00", AL1: "219.00", POS: "189.00" },
      shippingRates: { AL1: { allegroId: "rates-1" } },
      returnPolicy: { AL1: "return-1" },
      impliedWarranty: { AL1: "implied-1" },
    }),
  );
  return { productId, offerId };
}

it("creates the missing offer once and puts the model in the shop", async () => {
  const { productId, offerId } = await seedUnpublished();

  const first = await retry(offerId, "38");
  const second = await retry(offerId, "38");

  expect(first).toEqual({ ok: true, data: { warnings: [] } });
  expect(second).toEqual({ ok: true, data: { warnings: [] } });
  expect(creations()).toBe(1);
  const offer = await readStored<OfferWithId>("offers", offerId);
  expect(offer?.allegroOffersIds?.AL1?.["38"]).toEqual(expect.any(String));
  expect(await readStored<ProductWithId>("products", productId)).toMatchObject({
    creationStage: "done",
    offersIds: { czarny: offerId },
  });
});

it("creates nothing for a size without stock or for a leftover offer of a color", async () => {
  const soldOut = await seedUnpublished();
  const leftover = await seedUnpublished({ czarny: "the-offer-of-the-shop" });

  const results = [
    await retry(soldOut.offerId, "39"),
    await retry(leftover.offerId, "38"),
  ];

  for (const result of results) {
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
  }
  expect(creations()).toBe(0);
});
