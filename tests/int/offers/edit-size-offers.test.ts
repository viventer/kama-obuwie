import { FieldPath } from "firebase-admin/firestore";
import { beforeEach, expect, it, vi } from "vitest";
import { editOfferAction } from "@/modules/offers/actions";
import type { OfferWithId } from "@/modules/offers/schemas";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import { readStored, setAvailabilityAsVerified } from "../../drivers/offers";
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
import { testRedis } from "../../support/redis";
import { asRole } from "../../support/session";

// "Zmień dostępność" and "Edytuj ofertę" on an offer whose sizes have no Allegro offer (spec §4).

beforeEach(async () => {
  await wipeAll();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
});

const TITLE = "Sneakersy Marka czarne";
const stock = (pairs: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(pairs).map(([size, value]) => [size, { value }]),
  );
const terms = {
  sellingPrices: { DTC: "199.00", AL1: "219.00", POS: "189.00" },
  shippingRates: { AL1: { allegroId: "rates-1" } },
  returnPolicy: { AL1: "return-1" },
  impliedWarranty: { AL1: "implied-1" },
};
const externalIdOf = (size: string) => `Marka MC-001 czarny [AB2Cr${size}]`;

/** An offer of a published model: the sizes 38 and 39 are sold out and have no Allegro offer, 38 has its own price. */
async function seedColor(): Promise<string> {
  const productId = await seedProduct(
    buildProduct({
      creationStage: "done",
      categoryId: await seedCategory(buildCategory()),
      sizingTableId: await seedSizingTable(buildSizingTable()),
      responsibleProducer: { AL1: "Producent" },
      editedPhotos: [{ colorVariantName: "czarny", filePath: "photo.jpg" }],
    }),
  );
  return seedOffer(
    buildOffer({
      ...terms,
      productId,
      SKU: "AB2C",
      availability: stock({ "38": "0", "39": "0" }),
      allegroIndividualPrices: { "38": { value: "159.00" } },
    }),
  );
}

const creations = () =>
  fake.requests.filter(
    ({ method, url }) => method === "POST" && url === "/sale/product-offers",
  ).length;
const patches = () =>
  fake.requests.filter(({ method }) => method === "PATCH").length;

const idOf = async (offerId: string, size: string) =>
  (await readStored<OfferWithId>("offers", offerId))?.allegroOffersIds?.AL1?.[
    size
  ] ?? "";
const stockOf = async (offerId: string, size: string) =>
  (await readStored<OfferWithId>("offers", offerId))?.availability[size].value;

const sellInShop = (offerId: string, size: string, left: string) =>
  adminDB
    .collection("offers")
    .doc(offerId)
    .update(new FieldPath("availability", size, "value"), left);

it("raising a stock from 0 creates the offer once, with the price of the size, VAT and the invoice, and a stock of 0 creates none", async () => {
  const offerId = await seedColor();
  const raise = () =>
    setAvailabilityAsVerified({
      offerId,
      availability: stock({ "38": "3", "39": "0" }),
    });

  expect(await raise()).toMatchObject({ ok: true, data: { warnings: [] } });
  // Allegro has the stock and the price from the creation, nothing is sent after it.
  expect(patches()).toBe(0);
  expect(await raise()).toMatchObject({ ok: true, data: { warnings: [] } });

  expect(creations()).toBe(1);
  expect(fake.allegroOffers.get(await idOf(offerId, "38"))).toMatchObject({
    external: { id: externalIdOf("38") },
    stock: { available: 3 },
    sellingMode: { price: { amount: "159.00" } },
    payments: { invoice: "VAT" },
    taxSettings: { rates: [{ rate: "23.00", countryCode: "PL" }] },
  });
  expect(await idOf(offerId, "39")).toBe("");
});

it("a refused offer leaves the saved stock and a warning, and the next change creates it", async () => {
  const offerId = await seedColor();
  const availability = stock({ "38": "3", "39": "0" });
  fake.refusedOffers.add(`${TITLE} 38`);

  const refused = await setAvailabilityAsVerified({ offerId, availability });

  expect(refused).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("Rozmiar 38")] },
  });
  expect(await stockOf(offerId, "38")).toBe("3");
  expect(await idOf(offerId, "38")).toBe("");

  fake.refusedOffers.clear();
  const retried = await setAvailabilityAsVerified({ offerId, availability });
  expect(retried).toMatchObject({ ok: true, data: { warnings: [] } });
  expect(await idOf(offerId, "38")).not.toBe("");
  expect(fake.allegroOffers.size).toBe(1);
});

it("a sale during the creation is not undone by the stock of the request", async () => {
  const offerId = await seedColor();
  fake.beforeAllegroCreate = async () => {
    // The offer is saved with 3 by now. The shop sells one pair before Allegro answers.
    await sellInShop(offerId, "38", "2");
  };

  await setAvailabilityAsVerified({
    offerId,
    availability: stock({ "38": "3", "39": "0" }),
  });

  expect(await stockOf(offerId, "38")).toBe("2");
  expect(fake.allegroOffers.get(await idOf(offerId, "38"))).toMatchObject({
    stock: { available: 2 },
  });
});

it("editing an offer sends the title to a connected offer without the price of the whole offer, and nothing more to a new one", async () => {
  const offerId = await seedColor();
  // Allegro has the offer of size 38 from an attempt that was cut off, with another stock, price and title.
  fake.allegroOffers.set("found-38", {
    external: { id: externalIdOf("38") },
    name: "Old title 38",
    stock: { available: 5, unit: "PAIR" },
    sellingMode: { price: { amount: "300.00", currency: "PLN" } },
  });
  await sellInShop(offerId, "38", "2");
  await sellInShop(offerId, "39", "4");

  const result = await asRole("ADMIN", () =>
    editOfferAction({
      offerId,
      title: "New title sneakers black",
      ...terms,
      sellingPrices: { ...terms.sellingPrices, AL1: "229.00" },
    }),
  );

  expect(result).toMatchObject({ ok: true, data: { warnings: [] } });
  expect(await idOf(offerId, "38")).toBe("found-38");
  expect(fake.allegroOffers.get("found-38")).toMatchObject({
    name: "New title sneakers black 38",
    stock: { available: 2 },
    sellingMode: { price: { amount: "159.00" } },
  });
  // The new one is built from the saved data: the new price of the whole offer, which size 39 has no own price to.
  expect(creations()).toBe(1);
  expect(fake.allegroOffers.get(await idOf(offerId, "39"))).toMatchObject({
    stock: { available: 4 },
    sellingMode: { price: { amount: "229.00" } },
  });
});

it("an offer that is being created elsewhere is a warning, and the stock is saved", async () => {
  const offerId = await seedColor();
  await testRedis().set(`offer-create:${offerId}:38`, "publication-item", {
    px: 60_000,
  });

  const result = await setAvailabilityAsVerified({
    offerId,
    availability: stock({ "38": "3", "39": "0" }),
  });

  expect(result).toMatchObject({
    ok: true,
    data: {
      warnings: [
        "Rozmiar 38 (Allegro): Oferta tego rozmiaru właśnie powstaje.",
      ],
    },
  });
  expect(await stockOf(offerId, "38")).toBe("3");
  expect(creations()).toBe(0);
});

it("a change of one size leaves the stock of the others, which may have been sold since", async () => {
  const offerId = await seedColor();
  await setAvailabilityAsVerified({
    offerId,
    availability: stock({ "38": "2", "39": "2" }),
  });
  await sellInShop(offerId, "38", "0");
  const before = patches();

  await setAvailabilityAsVerified({
    offerId,
    availability: stock({ "39": "5" }),
  });

  expect(await stockOf(offerId, "38")).toBe("0");
  expect(await stockOf(offerId, "39")).toBe("5");
  expect(patches()).toBe(before + 1);
});
