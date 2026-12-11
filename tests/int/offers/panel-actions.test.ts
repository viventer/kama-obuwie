import { afterAll, beforeEach, expect, it, vi } from "vitest";
import type { ProductWithId } from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import {
  changePricesAsAdmin,
  getPublicOffer,
  postOfferAsAdmin,
  readStored,
  setAvailabilityAsVerified,
} from "../../drivers/offers";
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

const fake = await vi.hoisted(async () => {
  const { startP24Fake } = await import("../../drivers/p24Fake");
  return startP24Fake();
});

afterAll(() => fake.close());
beforeEach(async () => {
  await wipeAll();
  fake.reset();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
});

const TITLE = "Sneakersy Marka czarne";
const terms = {
  sellingPrices: { DTC: "199.00", AL1: "219.00", POS: "189.00" },
  shippingRates: { AL1: { allegroId: "rates-1" } },
  returnPolicy: { AL1: "return-1" },
  impliedWarranty: { AL1: "implied-1" },
};
const stock = (pairs: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(pairs).map(([size, value]) => [size, { value }]),
  );

const seedTestProduct = async (creationStage: "postOffer" | "done") =>
  seedProduct(
    buildProduct({
      creationStage,
      categoryId: await seedCategory(buildCategory()),
      sizingTableId: await seedSizingTable(buildSizingTable()),
      responsibleProducer: { AL1: "Producent" },
      editedPhotos: [
        { colorVariantName: "czarny", filePath: "products/photo.jpg" },
      ],
      description: [
        {
          elementsTypes: ["text"],
          elements: [{ content: "<p>{rozmiar}</p>" }],
        },
      ],
    }),
  );

it("a size that Allegro refuses is a warning: our stock and the other size are changed", async () => {
  fake.allegroOffers.set("al1-38", {}).set("al1-39", {});
  fake.refusedOffers.add("al1-38");
  const offerId = await seedOffer(
    buildOffer({
      SKU: "AB2C",
      allegroOffersIds: { AL1: { "38": "al1-38", "39": "al1-39" } },
    }),
  );
  const availability = stock({ "38": "5", "39": "0" });

  const result = await setAvailabilityAsVerified({ offerId, availability });

  expect(result).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("Rozmiar 38")] },
  });
  expect(
    (await readStored<OfferWithId>("offers", offerId))?.availability,
  ).toEqual(availability);
  expect(fake.allegroOffers.get("al1-39")).toEqual({
    stock: { available: 0, unit: "PAIR" },
    publication: { status: "ENDED" },
  });
});

it("a size without an Allegro offer, or with a deleted one, gets a new offer and its id is saved", async () => {
  const offerId = await seedOffer(
    buildOffer({
      ...terms,
      SKU: "AB2C",
      productId: await seedTestProduct("done"),
      allegroOffersIds: { AL1: { "38": "deleted" }, AL2: { "38": "al2-38" } },
    }),
  );

  const result = await setAvailabilityAsVerified({
    offerId,
    availability: stock({ "38": "3", "39": "4" }),
  });

  expect(result).toMatchObject({ ok: true, data: { warnings: [] } });
  const ids = (await readStored<OfferWithId>("offers", offerId))
    ?.allegroOffersIds;
  expect(ids?.AL2).toEqual({ "38": "al2-38" });
  expect(fake.allegroOffers.get(ids?.AL1?.["39"] ?? "")).toMatchObject({
    stock: { available: 4 },
    publication: { status: "ACTIVE" },
    sellingMode: { price: { amount: "219.00", currency: "PLN" } },
    external: { id: "Marka MC-001 czarny [AB2Cr39]" },
    description: {
      sections: [{ items: [{ type: "TEXT", content: "<p>39</p>" }] }],
    },
  });
  expect(ids?.AL1?.["38"]).not.toBe("deleted");
});

it("new prices are saved with the price history and sent to Allegro by size", async () => {
  fake.allegroOffers.set("al1-38", {});
  const offerId = await seedOffer(
    buildOffer({
      ...terms,
      sellingPrices: { ...terms.sellingPrices, AL2: "180.00" },
      allegroOffersIds: { AL1: { "38": "al1-38" } },
    }),
  );

  const result = await changePricesAsAdmin({
    offerId,
    DTC: "149.00",
    AL1: "169.00",
    POS: "189.00",
    sizePrices: { "38": { value: "159.00" }, "39": { value: "169.00" } },
  });

  expect(result).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("rozmiaru 39")] },
  });
  expect(await readStored<OfferWithId>("offers", offerId)).toMatchObject({
    sellingPrices: { DTC: "149.00", AL1: "169.00", AL2: "180.00" },
    allegroIndividualPrices: { "38": { value: "159.00" } },
    priceHistory: { DTC: [{ price: "149.00" }], AL1: [{ price: "169.00" }] },
  });
  expect(fake.allegroOffers.get("al1-38")).toEqual({
    sellingMode: { price: { amount: "159.00", currency: "PLN" } },
  });
});

it("posting an offer keeps the sizes Allegro took, and can be repeated when it refused the first one", async () => {
  const productId = await seedTestProduct("postOffer");
  const offerId = await seedOffer({ productId } as OfferWithId);
  const post = () =>
    postOfferAsAdmin({
      offerId,
      values: {
        ...terms,
        title: { czarny: TITLE },
        availability: stock({ "38": "1", "39": "2" }),
        addToMerchantCenter: false,
      },
    });

  fake.refusedOffers.add(`${TITLE} 38`);
  expect(await post()).toMatchObject({
    ok: false,
    error: { code: "EXTERNAL" },
  });
  expect(fake.allegroOffers.size).toBe(0);
  expect(await readStored<ProductWithId>("products", productId)).toMatchObject({
    creationStage: "postOffer",
  });

  fake.refusedOffers = new Set([`${TITLE} 39`]);
  expect(await post()).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("czarny, rozmiar 39")] },
  });
  const offer = await readStored<OfferWithId>("offers", offerId);
  const allegroId = offer?.allegroOffersIds?.AL1?.["38"] ?? "";
  expect(Object.keys(offer?.allegroOffersIds?.AL1 ?? {})).toEqual(["38"]);
  expect(fake.allegroOffers.get(allegroId)).toMatchObject({
    stock: { available: 1 },
    payments: { invoice: "VAT" },
  });
  expect(await readStored<ProductWithId>("products", productId)).toMatchObject({
    creationStage: "done",
    offersIds: { czarny: offerId },
    SKU: { czarny: offer?.SKU },
  });
});

it("the public offer holds stock and prices only, and a missing one is 404", async () => {
  const id = await seedOffer(
    buildOffer({ SKU: "AB2C", allegroOffersIds: { AL1: { "38": "al1-38" } } }),
  );

  const found = await getPublicOffer(id);
  expect(await found.response.json()).toEqual({
    data: {
      id,
      SKU: "AB2C",
      signature: "Marka MC-001 czarny",
      availability: stock({ "38": "2", "39": "2" }),
      sellingPrices: { DTC: "199.00" },
    },
  });
  expect((await getPublicOffer("missing")).status).toBe(404);
});
