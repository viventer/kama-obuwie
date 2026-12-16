import { FieldPath } from "firebase-admin/firestore";
import { beforeEach, expect, it, vi } from "vitest";
import type { OfferWithId } from "@/modules/offers/schemas";
import { createMissingSizeOffer } from "@/modules/offers/server/allegro/sizeOffers";
import { RetryableError } from "@/server/background-actions/errors";
import { adminDB } from "@/server/firebase";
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
import { testRedis } from "../../support/redis";

// A mistake here is a second offer on the live account.

beforeEach(async () => {
  await wipeAll();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
});

const RANGE = "36-37";
const externalIdOf = (size: string) => `Marka MC-001 czarny [AB2Cr${size}]`;

/** A color of a published model: a size that is a range and has its own price, and a size 38. */
async function seedColor(): Promise<string> {
  const productId = await seedProduct(
    buildProduct({
      categoryId: await seedCategory(buildCategory()),
      sizingTableId: await seedSizingTable(
        buildSizingTable({
          insoleLengths: [
            { size: RANGE, insoleLength: 23.5 },
            { size: "38", insoleLength: 24.5 },
          ],
        }),
      ),
      responsibleProducer: { AL1: "Producent" },
      editedPhotos: [{ colorVariantName: "czarny", filePath: "photo.jpg" }],
    }),
  );
  return seedOffer(
    buildOffer({
      productId,
      SKU: "AB2C",
      sellingPrices: { DTC: "199.00", AL1: "219.00" },
      shippingRates: { AL1: { allegroId: "rates-1" } },
      returnPolicy: { AL1: "return-1" },
      impliedWarranty: { AL1: "implied-1" },
      availability: { [RANGE]: { value: "3" }, "38": { value: "3" } },
      allegroIndividualPrices: { [RANGE]: { value: "159.00" } },
      allegroOffersIds: { AL2: { "38": "al2-38" } },
    }),
  );
}

const create = (
  offerId: string,
  size: string,
  lockOwner: string,
  signal = new AbortController().signal,
) => createMissingSizeOffer(offerId, size, { signal, lockOwner });

const sellInShop = (offerId: string, size: string, left: string) =>
  adminDB
    .collection("offers")
    .doc(offerId)
    .update(new FieldPath("availability", size, "value"), left);

const changePrice = (offerId: string, price: string) =>
  adminDB
    .collection("offers")
    .doc(offerId)
    .update(new FieldPath("sellingPrices", "AL1"), price);

const idsOf = async (offerId: string) =>
  (await readStored<OfferWithId>("offers", offerId))?.allegroOffersIds;

const creations = () =>
  fake.requests.filter(
    ({ method, url }) => method === "POST" && url === "/sale/product-offers",
  ).length;

it("two creations of one size at once give one offer, with the price of the size, VAT and the invoice", async () => {
  const offerId = await seedColor();
  // An ended offer of the same size does not count.
  fake.allegroOffers.set("ended", {
    external: { id: externalIdOf(RANGE) },
    publication: { status: "ENDED" },
  });
  let second: unknown;
  fake.beforeAllegroCreate = async () => {
    fake.beforeAllegroCreate = null;
    second = await create(offerId, RANGE, "edit").catch((error) => error);
  };

  const { allegroId } = await create(offerId, RANGE, "publication");

  expect(second).toBeInstanceOf(RetryableError);
  expect(creations()).toBe(1);
  expect(await idsOf(offerId)).toEqual({
    AL1: { [RANGE]: allegroId },
    AL2: { "38": "al2-38" },
  });
  expect(fake.allegroOffers.get(allegroId ?? "")).toMatchObject({
    external: { id: externalIdOf(RANGE) },
    sellingMode: { price: { amount: "159.00" } },
    payments: { invoice: "VAT" },
    taxSettings: { rates: [{ rate: "23.00", countryCode: "PL" }] },
  });
  // The lock is free again, and the size has its offer.
  expect(await create(offerId, RANGE, "edit")).toEqual({ allegroId });
  expect(creations()).toBe(1);
});

it("an offer whose creation was cut off before its id was saved is connected, not created again", async () => {
  const offerId = await seedColor();
  const results: unknown[] = [];

  for (const [size, nextOwner] of [
    [RANGE, "publication"],
    ["38", "edit"],
  ]) {
    const interrupted = new AbortController();
    fake.mode.allegroCreate = "stalled";
    fake.beforeAllegroCreate = async () => {
      // Later than the first half of the answer.
      setTimeout(() => interrupted.abort(), 200);
    };
    const cutOff = await create(
      offerId,
      size,
      "publication",
      interrupted.signal,
    ).catch((error) => error);

    // The outcome is unknown: nobody else may try, and a failed search creates nothing and changes nothing.
    fake.mode.allegroSearch = "down";
    const failedSearch = await create(offerId, size, "publication").catch(
      (error) => error,
    );
    fake.mode.allegroSearch = "ok";
    const someoneElse = await create(offerId, size, "edit").catch(
      (error) => error,
    );
    // The shop sold two pairs in the meantime.
    await sellInShop(offerId, size, "1");
    if (nextOwner === "edit") {
      await testRedis().del(`offer-create:${offerId}:${size}`); // it expired
    }
    const { allegroId } = await create(offerId, size, nextOwner);
    results.push([
      cutOff,
      failedSearch instanceof RetryableError,
      someoneElse instanceof RetryableError,
      fake.allegroOffers.get(allegroId ?? "")?.stock,
      (await idsOf(offerId))?.AL1?.[size] === allegroId,
    ]);
  }

  const noAnswer = expect.objectContaining({ name: "AllegroError", status: 0 });
  const connected = { available: 1, unit: "PAIR" };
  expect(results).toEqual([
    [noAnswer, true, true, connected, true],
    [noAnswer, true, true, connected, true],
  ]);
  expect(creations()).toBe(2);
});

it("a stock and a price changed during the creation reach Allegro, and a lock taken over by someone else stays", async () => {
  const offerId = await seedColor();
  const lockKey = `offer-create:${offerId}:38`;
  fake.beforeAllegroCreate = async () => {
    await sellInShop(offerId, "38", "0");
    await changePrice(offerId, "229.00");
    await testRedis().set(lockKey, "someone-else");
  };

  const { allegroId } = await create(offerId, "38", "publication");

  expect(fake.allegroOffers.get(allegroId ?? "")).toMatchObject({
    stock: { available: 0 },
    publication: { status: "ENDED" },
    sellingMode: { price: { amount: "229.00" } },
  });
  expect(await testRedis().get(lockKey)).toBe("someone-else");
});

it("a found offer gets our stock and price, also when the last pair was sold, and a size that never had stock gets nothing", async () => {
  const offerId = await seedColor();
  for (const [id, size] of [
    ["left-range", RANGE],
    ["left-38", "38"],
  ]) {
    fake.allegroOffers.set(id, {
      external: { id: externalIdOf(size) },
      stock: { available: 3, unit: "PAIR" },
      sellingMode: { price: { amount: "300.00", currency: "PLN" } },
    });
  }
  await sellInShop(offerId, "38", "0");

  await create(offerId, RANGE, "publication");
  await create(offerId, "38", "publication");

  expect((await idsOf(offerId))?.AL1).toEqual({
    [RANGE]: "left-range",
    "38": "left-38",
  });
  expect(fake.allegroOffers.get("left-range")).toMatchObject({
    stock: { available: 3 },
    sellingMode: { price: { amount: "159.00" } },
  });
  expect(fake.allegroOffers.get("left-38")).toMatchObject({
    stock: { available: 0 },
    publication: { status: "ENDED" },
    sellingMode: { price: { amount: "219.00" } },
  });

  // Neither a legacy offer nor one without a SKU has the data to build an offer. They do not need it.
  const empty = { availability: { "38": { value: "0" } } };
  const legacyId = await seedOffer(buildOffer({ ...empty, SKU: "LEGA" }));
  const noSkuId = await seedOffer(buildOffer(empty));
  for (const id of [legacyId, noSkuId]) {
    expect(await create(id, "38", "edit")).toEqual({ allegroId: null });
  }
  expect(creations()).toBe(0);
});

it("an attempt cut off after the id was saved is finished by the next one", async () => {
  const offerId = await seedColor();
  const interrupted = new AbortController();
  fake.beforeAllegroCreate = async () => {
    await sellInShop(offerId, "38", "1");
    await changePrice(offerId, "229.00");
    // The offer is created by then, and Allegro does not answer to its stock.
    setTimeout(() => interrupted.abort(), 1000);
  };
  fake.mode.allegroPatch = "ignored";

  const cutOff = await create(
    offerId,
    "38",
    "publication",
    interrupted.signal,
  ).catch((error) => error);
  const savedId = (await idsOf(offerId))?.AL1?.["38"];
  fake.mode.allegroPatch = "ok";
  const { allegroId } = await create(offerId, "38", "publication");

  expect(cutOff).toMatchObject({ name: "AllegroError", status: 0 });
  expect(allegroId).toBe(savedId);
  expect(fake.allegroOffers.get(allegroId ?? "")).toMatchObject({
    stock: { available: 1 },
    sellingMode: { price: { amount: "229.00" } },
  });
  expect(creations()).toBe(1);
});
