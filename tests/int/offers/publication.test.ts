import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { AllegroError } from "@/integrations/allegro/client";
import {
  confirmItem,
  retryItems,
} from "@/modules/background-actions/server/service";
import type { ProductWithId } from "@/modules/catalog/schemas";
import {
  editOfferAction,
  saveProductDescriptionAction,
  saveProductParametersAction,
} from "@/modules/offers/actions";
import type {
  OfferWithId,
  PostOfferFormValues,
} from "@/modules/offers/schemas";
import { createMissingSizeOffer } from "@/modules/offers/server/allegro/sizeOffers";
import { toItemError } from "@/modules/offers/server/publication/fixes";
import { publishModel } from "@/modules/offers/server/publication/model";
import {
  prepareModelOffers,
  startModelPublication,
} from "@/modules/offers/server/service";
import type { Actor } from "@/server/auth/permissions";
import type { DataError } from "@/server/background-actions/errors";
import {
  claimItem,
  readItems,
  readSummaries,
  readSummary,
} from "@/server/background-actions/store";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import {
  publishModelAsAdmin,
  readStored,
  runPublication,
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
import { asRole } from "../../support/session";
import { withRequest } from "../../support/shims/next/request-context";

// A mistake here is a second offer on the live account, a lost offer id or a sold pair back on sale.

const LISTING_DELAY_MS = 30_000;
/** Runs instead of the wait of `verify` between its two searches. */
let duringWait: () => void;
let waits = 0;

beforeEach(async () => {
  await wipeAll();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
  duringWait = () => {};
  waits = 0;
  const setRealTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    callback: () => void,
    ms?: number,
    ...args: []
  ) => {
    if (ms !== LISTING_DELAY_MS) return setRealTimeout(callback, ms, ...args);
    waits += 1;
    duringWait();
    return setRealTimeout(callback, 0);
  }) as typeof setTimeout);
});

const anna: Actor = { kind: "user", userId: "anna", role: "VERIFIED" };
const [BLACK, WHITE] = ["czarny", "biały"];
const TITLES = {
  [BLACK]: "Sneakersy Marka czarne",
  [WHITE]: "Sneakersy Marka białe",
};

async function seedModel(
  overrides: Parameters<typeof buildProduct>[0] = {},
  table: Parameters<typeof buildSizingTable>[0] = {},
): Promise<string> {
  return seedProduct(
    buildProduct({
      creationStage: "postOffer",
      colorVariants: [{ color: BLACK }, { color: WHITE }],
      categoryId: await seedCategory(buildCategory()),
      sizingTableId: await seedSizingTable(
        buildSizingTable({ allegroId: "size-table-1", ...table }),
      ),
      responsibleProducer: { AL1: "Producent" },
      editedPhotos: [BLACK, WHITE].map((colorVariantName) => ({
        colorVariantName,
        filePath: `products/${colorVariantName}.jpg`,
      })),
      ...overrides,
    }),
  );
}

const stock = (pairs38: string, pairs39: string) => ({
  "38": { value: pairs38 },
  "39": { value: pairs39 },
});

const formValues = (
  overrides: Partial<PostOfferFormValues> = {},
): PostOfferFormValues => ({
  title: TITLES,
  sellingPrices: { DTC: "199.00", AL1: "219.00", POS: "189.00" },
  shippingRates: { AL1: { allegroId: "rates-1" } },
  returnPolicy: { AL1: "return-1" },
  impliedWarranty: { AL1: "implied-1" },
  availability: stock("1", "2"),
  addToMerchantCenter: false,
  ...overrides,
});

/** Publishes the model with these values, as one "Wystaw" does. */
async function post(
  productId: string,
  overrides: Partial<PostOfferFormValues> = {},
  actionId: string = randomUUID(),
) {
  const values = formValues(overrides);
  return {
    actionId,
    result: await publishModelAsAdmin({ actionId, productId, values }),
  };
}

const readProduct = (id: string) => readStored<ProductWithId>("products", id);

/** The saved offers of the model by color. */
async function readOffers(productId: string) {
  const { docs } = await adminDB
    .collection("offers")
    .where("productId", "==", productId)
    .get();
  return Object.fromEntries(
    docs.map((doc) => [
      doc.get("colorVariantName") ?? "draft",
      { ...doc.data(), id: doc.id } as OfferWithId,
    ]),
  );
}

const creations = () =>
  fake.requests.filter(
    ({ method, url }) => method === "POST" && url === "/sale/product-offers",
  ).length;

const states = async (actionId: string) =>
  Object.fromEntries(
    (await readItems(actionId)).map(({ name, state }) => [name, state]),
  );

/** A worker that took the item and died: its claim has expired, so the outcome is unknown. */
const loseWorker = (actionId: string, key: string) =>
  claimItem({ id: actionId, type: "offers.publish" }, key, {
    now: Date.now(),
    deadline: Date.now() - 1,
    claimId: randomUUID(),
  });

/** Allegro creates the offer, but its answer never arrives and the worker is gone. */
async function loseAnswer(actionId: string, key: string): Promise<void> {
  await loseWorker(actionId, key);
  const cutOff = new AbortController();
  fake.mode.allegroCreate = "stalled";
  fake.beforeAllegroCreate = async () => {
    setTimeout(() => cutOff.abort(), 200);
  };
  const [offerId, size] = key.split(":");
  await createMissingSizeOffer(offerId, size, {
    signal: cutOff.signal,
    lockOwner: `${actionId}:${key}`,
  }).catch(() => {});
  fake.mode.allegroCreate = "ok";
  fake.beforeAllegroCreate = null;
}

const saveParameters = (productId: string, product: Partial<ProductWithId>) =>
  asRole("ADMIN", () => saveProductParametersAction({ productId, product }));

it("only sizes in stock get an offer, and after the first one the whole model is in the shop", async () => {
  const productId = await seedModel();

  const { actionId, result } = await post(productId, {
    availability: stock("0", "2"),
  });
  expect(result).toEqual({ ok: true, data: { warnings: [] } });
  expect(await states(actionId)).toEqual({
    "czarny, rozmiar 39": "waiting",
    "biały, rozmiar 39": "waiting",
  });
  expect((await readProduct(productId))?.creationStage).toBe("postOffer");

  const [first, second] = await readItems(actionId);
  await runPublication(actionId, [first.key]);
  const offers = await readOffers(productId);
  // Bundles and highlights tell a new model by this date.
  expect(offers[BLACK].createdAt).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  const published = {
    creationStage: "done",
    offersIds: { [BLACK]: offers[BLACK].id, [WHITE]: offers[WHITE].id },
    SKU: { [BLACK]: offers[BLACK].SKU, [WHITE]: offers[WHITE].SKU },
  };
  expect(await readProduct(productId)).toMatchObject(published);

  await runPublication(actionId, [second.key]);
  expect(creations()).toBe(2);
  expect(await readProduct(productId)).toMatchObject(published);
  expect((await readOffers(productId))[WHITE]).toMatchObject({
    availability: stock("0", "2"),
    allegroOffersIds: { AL1: { "39": expect.any(String) } },
  });
});

it("two clicks at once save one set of offers and start one action", async () => {
  const productId = await seedModel();
  // Without saved offers, and with two empty ones left by the removed "Wystaw ofertę".
  const [a, b] = await Promise.all(
    [0, 1].map(() =>
      prepareModelOffers(anna, {
        productId,
        values: {
          ...formValues(),
          availability: { [BLACK]: stock("1", "2"), [WHITE]: stock("3", "0") },
        },
      }),
    ),
  );
  expect(b).toEqual(a);
  const twoDrafts = await seedModel();
  for (const _ of [0, 1]) {
    await adminDB.collection("offers").add({ productId: twoDrafts });
  }
  const clicks = randomUUID();
  const results = await Promise.all(
    [0, 1].map(() => post(twoDrafts, {}, clicks)),
  );

  expect(results.map(({ result }) => result.ok)).toEqual([true, true]);
  for (const id of [productId, twoDrafts]) {
    const { size } = await adminDB
      .collection("offers")
      .where("productId", "==", id)
      .get();
    expect(size).toBe(2);
  }
  expect((await readSummaries()).map(({ id }) => id)).toEqual([clicks]);
  await runPublication(clicks);
  expect(creations()).toBe(4);
});

it("a worker lost after any step leaves no second offer, and the model still gets to the shop", async () => {
  const productId = await seedModel();
  const { actionId } = await post(productId, { availability: stock("1", "0") });
  const [black, white] = await readItems(actionId);

  // Lost between the saved id and the write of the product.
  await loseWorker(actionId, black.key);
  await createMissingSizeOffer(black.key.split(":")[0], "38", {
    signal: new AbortController().signal,
    lockOwner: `${actionId}:${black.key}`,
  });
  expect((await readProduct(productId))?.creationStage).toBe("postOffer");
  await runPublication(actionId, [black.key]);
  expect((await readProduct(productId))?.creationStage).toBe("done");
  expect(waits).toBe(0);

  // Lost before the id was saved, and Allegro lists the offer only after the first search.
  await loseAnswer(actionId, white.key);
  const [[id, offer]] = [...fake.allegroOffers].slice(-1);
  fake.allegroOffers.delete(id);
  duringWait = () => fake.allegroOffers.set("3333333333", offer);
  await runPublication(actionId, [white.key]);

  expect(waits).toBe(1);
  expect(await states(actionId)).toEqual({
    "czarny, rozmiar 38": "succeeded",
    "biały, rozmiar 38": "succeeded",
  });
  expect((await readOffers(productId))[WHITE].allegroOffersIds?.AL1).toEqual({
    "38": "3333333333",
  });
  expect(creations()).toBe(2);
});

it("a second 'Wystaw' after a part of the offers creates only the missing ones and keeps the stock sold since", async () => {
  const productId = await seedModel();
  fake.refusedOffers.add(`${TITLES[WHITE]} 38`).add(`${TITLES[WHITE]} 39`);
  const first = await post(productId);
  await runPublication(first.actionId);
  expect(await states(first.actionId)).toEqual({
    "czarny, rozmiar 38": "succeeded",
    "czarny, rozmiar 39": "succeeded",
    "biały, rozmiar 38": "data_error",
    "biały, rozmiar 39": "data_error",
  });
  const before = await readOffers(productId);
  // The shop sells every color of the model, so also the one that Allegro refused.
  for (const name of [BLACK, WHITE]) {
    await adminDB
      .collection("offers")
      .doc(before[name].id)
      .update({ availability: stock("1", "0") });
  }

  fake.refusedOffers.clear();
  const again = await post(productId, {
    title: { ...TITLES, [WHITE]: "Inny tytuł tego modelu" },
    availability: stock("5", "5"),
  });

  expect(again.result).toMatchObject({ ok: true });
  expect(await states(again.actionId)).toEqual({
    "biały, rozmiar 38": "waiting",
  });
  expect((await readSummary(first.actionId))?.state).toBe("resolved");
  await runPublication(again.actionId);
  const after = await readOffers(productId);
  for (const name of [BLACK, WHITE]) {
    expect(after[name]).toMatchObject({
      id: before[name].id,
      SKU: before[name].SKU,
      title: before[name].title,
      availability: stock("1", "0"),
    });
  }
  // Two refusals, two offers of the first try and one of the second.
  expect(creations()).toBe(5);
  expect(fake.allegroOffers.size).toBe(3);

  // Everything is on sale: nothing to start.
  const last = await post(productId);
  expect(last.result.ok).toBe(true);
  expect(await readSummary(last.actionId)).toBeNull();
});

it("before the model is in the shop a new publication replaces the saved offers, except a color that Allegro already has", async () => {
  const productId = await seedModel();
  for (const name of [BLACK, WHITE]) {
    for (const size of ["38", "39"]) {
      fake.refusedOffers.add(`${TITLES[name]} ${size}`);
    }
  }
  const first = await post(productId, {
    sellingPrices: { DTC: "999.00", AL1: "999.00" },
    warranty: { AL1: "warranty-1" },
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  await runPublication(first.actionId);
  const before = await readOffers(productId);
  expect((await readProduct(productId))?.creationStage).toBe("postOffer");
  await adminDB
    .collection("offers")
    .doc(before[WHITE].id)
    .update({ allegroOffersIds: { AL1: { "38": "1111111111" } } });

  // An earlier try may have made an offer without an answer, so a corrected code does not change the signature.
  expect(
    await saveParameters(productId, { manufacturerCode: "MC-002" }),
  ).toMatchObject({ ok: true });

  // No offer was made, so the entries of Merchant Center ended at once and the correction takes them again.
  expect(await states(first.actionId)).toMatchObject({
    "czarny, Merchant Center": "data_error",
  });
  const again = await post(productId, {
    title: {
      [BLACK]: "Poprawiony tytuł modelu",
      [WHITE]: "Inny tytuł tego modelu",
    },
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  expect(again.result).toMatchObject({ ok: true });
  expect(Object.keys(await states(again.actionId))).toEqual([
    "czarny, rozmiar 38",
    "czarny, rozmiar 39",
    "biały, rozmiar 39",
    "czarny, Merchant Center",
    "biały, Merchant Center",
  ]);
  const after = await readOffers(productId);
  expect(after[BLACK]).toMatchObject({
    id: before[BLACK].id,
    SKU: before[BLACK].SKU,
    signature: "Marka MC-001 czarny",
    title: "Poprawiony tytuł modelu",
    priceHistory: { DTC: [{ price: "199.00" }] },
  });
  expect(after[BLACK]).not.toHaveProperty("warranty");
  expect(after[WHITE]).toMatchObject({
    id: before[WHITE].id,
    title: TITLES[WHITE],
    sellingPrices: { AL1: "999.00" },
  });
});

it("the server refuses an incomplete model before it saves anything, and again at the start", async () => {
  const row = (image: string) => [
    { elementsTypes: ["image" as const], elements: [{ image }] },
  ];
  const cases: [string, string, Partial<PostOfferFormValues>][] = [
    [
      "Dwa kolory mają tę samą nazwę",
      await seedModel({
        colorVariants: [{ color: BLACK }, { color: "szary", shade: BLACK }],
      }),
      {},
    ],
    ["nie ma na Allegro", await seedModel({}, { allegroId: "" }), {}],
    ["Opis używa zdjęcia 2", await seedModel({ description: row("2") }), {}],
    [
      "jest za długi",
      await seedModel(
        {},
        { insoleLengths: [{ size: "36-37", insoleLength: 23 }] },
      ),
      {
        title: { ...TITLES, [WHITE]: `Sneakersy Marka ${"b".repeat(56)}` },
        availability: { "36-37": { value: "1" } },
      },
    ],
    ["większy niż 0", await seedModel(), { availability: stock("0", "0") }],
  ];
  for (const [message, productId, overrides] of cases) {
    const { actionId, result } = await post(productId, overrides);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID", message: expect.stringContaining(message) },
    });
    expect(await readOffers(productId)).toEqual({});
    expect(await readSummary(actionId)).toBeNull();
  }

  const productId = await seedModel();
  await prepareModelOffers(anna, {
    productId,
    values: {
      ...formValues(),
      availability: { [BLACK]: stock("1", "1"), [WHITE]: stock("1", "1") },
    },
  });
  await adminDB
    .collection("products")
    .doc(productId)
    .update({ description: row("2") });
  await expect(
    startModelPublication(anna, { actionId: randomUUID(), productId }),
  ).rejects.toMatchObject({ code: "INVALID" });
  expect(creations()).toBe(0);
});

it("Merchant Center waits for the model to be in the shop, and its failure leaves the Allegro offers", async () => {
  const productId = await seedModel();
  const { actionId } = await post(productId, {
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  const items = await readItems(actionId);
  const gmc = items.slice(-2);
  expect(gmc.map(({ key }) => key.endsWith(":gmc"))).toEqual([true, true]);

  await runPublication(actionId, [gmc[0].key]);
  // Google has no keys here, so it fails.
  await runPublication(actionId, [
    ...items.slice(0, -2).map(({ key }) => key),
    gmc[1].key,
  ]);

  const [early, refused] = (await readItems(actionId)).slice(-2);
  expect(early).toMatchObject({
    state: "retrying",
    reason: "Modelu nie ma jeszcze w sklepie.",
  });
  expect(refused).toMatchObject({
    state: "retrying",
    reason: expect.stringContaining("Google Merchant Center"),
  });
  expect((await readProduct(productId))?.creationStage).toBe("done");
  expect(fake.allegroOffers.size).toBe(4);
});

it("Merchant Center of a model without any Allegro offer fails at once and ends the publication", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  for (const size of ["38", "39"]) {
    fake.refusedOffers.add(`${TITLES[BLACK]} ${size}`);
  }
  const { actionId } = await post(productId, {
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  await runPublication(actionId);

  const offer = (await readOffers(productId))[BLACK];
  expect((await readItems(actionId)).at(-1)).toMatchObject({
    key: `${offer.id}:gmc`,
    state: "data_error",
    reason: "Nie powstała żadna oferta Allegro, więc modelu nie ma w sklepie.",
    fix: { href: `/admin-panel/offers/${offer.id}` },
  });
  expect((await readSummary(actionId))?.state).toBe("failed");
});

it("Merchant Center keeps waiting while a size may still make an offer or one already exists", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  for (const size of ["38", "39"]) {
    fake.refusedOffers.add(`${TITLES[BLACK]} ${size}`);
  }
  const { actionId } = await post(productId, {
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  const [size38, size39, gmc] = await readItems(actionId);

  // 39 still waits.
  await runPublication(actionId, [size38.key, gmc.key]);
  expect(await states(actionId)).toMatchObject({
    "czarny, Merchant Center": "retrying",
  });
  expect((await readSummary(actionId))?.state).toBe("running");

  expect(size39.state).toBe("waiting");
});

it("Merchant Center keeps waiting when an earlier publication already made an offer", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  fake.refusedOffers.add(`${TITLES[BLACK]} 38`);
  const { actionId } = await post(productId, {
    availability: stock("1", "0"),
    addToMerchantCenter: true,
    merchantCenterTitle: TITLES,
  });
  const [size38, gmc] = await readItems(actionId);
  await runPublication(actionId, [size38.key]);
  // Its offer is saved, but it ended before it put the model in the shop.
  const offer = (await readOffers(productId))[BLACK];
  await adminDB
    .collection("offers")
    .doc(offer.id)
    .update({ allegroOffersIds: { AL1: { "39": "1111111111" } } });

  await runPublication(actionId, [gmc.key]);
  expect(await states(actionId)).toMatchObject({
    "czarny, rozmiar 38": "data_error",
    "czarny, Merchant Center": "retrying",
  });
});

it("an offer that may exist blocks a new publication until a person gives its number", async () => {
  const productId = await seedModel();
  const { actionId } = await post(productId, { availability: stock("1", "0") });
  const [black, white] = await readItems(actionId);
  await loseWorker(actionId, black.key);
  fake.mode.allegroSearch = "down";
  await runPublication(actionId, [black.key]);
  fake.mode.allegroSearch = "ok";
  const [item] = await readItems(actionId);
  expect(item).toMatchObject({
    state: "needs_check",
    check: { serviceHref: expect.stringContaining("/my-assortment") },
  });

  // Sold out in the meantime: the offer may still be on sale, so the size is not settled.
  const offer = (await readOffers(productId))[BLACK];
  await adminDB
    .collection("offers")
    .doc(offer.id)
    .update({ availability: stock("0", "0") });

  const again = await post(productId, { availability: stock("7", "0") });
  expect(again.result).toMatchObject({
    ok: false,
    error: {
      code: "CONFLICT",
      message: expect.stringContaining("„czarny, rozmiar 38” jest już"),
    },
  });
  expect((await readOffers(productId))[BLACK].availability).toEqual(
    stock("0", "0"),
  );
  await runPublication(actionId, [white.key]);
  expect((await readSummary(actionId))?.state).toBe("failed");
  await adminDB
    .collection("offers")
    .doc(offer.id)
    .update({ availability: stock("3", "0") });

  fake.allegroOffers
    .set("1111111111", { external: { id: "Marka MC-001 czarny [XXXXr38]" } })
    .set("2222222222", {
      external: { id: `Marka MC-001 czarny [${offer.SKU}r38]` },
    });
  const confirm = (number: string) =>
    withRequest({}, () =>
      confirmItem(anna, { actionId, key: black.key, number }),
    );
  await expect(confirm("1111111111")).rejects.toMatchObject({
    message: "Ten numer należy do innej oferty.",
  });
  await confirm("2222222222");

  expect((await readOffers(productId))[BLACK].allegroOffersIds?.AL1).toEqual({
    "38": "2222222222",
  });
  expect(fake.allegroOffers.get("2222222222")).toMatchObject({
    stock: { available: 3 },
    sellingMode: { price: { amount: "219.00" } },
  });
  expect((await readSummary(actionId))?.state).toBe("succeeded");
});

it("a code corrected during the publication does not hide the offers that Allegro already has", async () => {
  const productId = await seedModel();
  const { actionId } = await post(productId, { availability: stock("1", "1") });
  const [black38, black39, white38, white39] = await readItems(actionId);
  for (const [{ key }, number] of [
    [black38, "1111111111"],
    [white38, "2222222222"],
  ] as const) {
    await loseAnswer(actionId, key);
    const [[fakeId, offer]] = [...fake.allegroOffers].slice(-1);
    fake.allegroOffers.delete(fakeId);
    fake.allegroOffers.set(number, offer);
  }

  await saveParameters(productId, { manufacturerCode: "MC-002" });
  fake.mode.allegroSearch = "down";
  await runPublication(actionId, [black38.key]);
  fake.mode.allegroSearch = "ok";
  await withRequest({}, () =>
    confirmItem(anna, { actionId, key: black38.key, number: "1111111111" }),
  );
  await runPublication(actionId, [white38.key, black39.key, white39.key]);

  expect((await readSummary(actionId))?.counts.succeeded).toBe(4);
  expect(creations()).toBe(4);
  const offers = await readOffers(productId);
  expect(offers[BLACK].allegroOffersIds?.AL1["38"]).toBe("1111111111");
  expect(offers[WHITE].allegroOffersIds?.AL1["38"]).toBe("2222222222");
  for (const name of [BLACK, WHITE]) {
    expect(offers[name].signature).toBe(`Marka MC-001 ${name}`);
    expect(
      [...fake.allegroOffers.values()].map(({ external }) => external),
    ).toContainEqual({
      id: `Marka MC-001 ${name} [${offers[name].SKU}r39]`,
    });
  }
});

it("parameters saved from a form opened before the first offer leave the model in the shop", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  const { actionId } = await post(productId);
  await runPublication(actionId);

  const saved = await saveParameters(productId, {
    otherInfo: "Nowy opis",
    creationStage: "postOffer",
  });

  expect(saved.ok).toBe(true);
  expect(await readProduct(productId)).toMatchObject({
    otherInfo: "Nowy opis",
    creationStage: "done",
  });
});

it("the id of a publication that ended without everything does not start again, a running or a finished one passes", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  fake.refusedOffers.add(`${TITLES[BLACK]} 38`);
  const { actionId } = await post(productId, {
    availability: stock("1", "0"),
  });
  const restart = () =>
    withRequest({}, () => startModelPublication(anna, { actionId, productId }));

  await expect(restart()).resolves.toBeDefined();
  await runPublication(actionId);
  await expect(restart()).rejects.toMatchObject({
    code: "CONFLICT",
    message: expect.stringContaining("„Akcje w tle”"),
  });
  fake.refusedOffers.clear();
  const [{ key }] = await readItems(actionId);
  await retryItems(anna, { actionId, keys: [key] });
  await runPublication(actionId);
  await expect(restart()).resolves.toEqual({ warnings: [] });
  expect(await readSummaries()).toHaveLength(1);
});

it("an old offer edited after its product was started again does not put the unfinished product in the shop", async () => {
  for (const [creationStage, isLinked] of [
    ["photos", false],
    ["photos", true],
    ["postOffer", false],
    ["postOffer", true],
  ] as const) {
    await wipeAll();
    await connectFakeAllegro();
    fake.allegroOffers.clear();
    fake.allegroOffers.set("old-38", {});
    const productId = await seedModel({
      creationStage,
      colorVariants: [{ color: BLACK }],
    });
    const offerId = await seedOffer(
      buildOffer({
        productId: isLinked ? productId : null,
        SKU: "AB2C",
        sellingPrices: { AL1: "219.00" },
        shippingRates: { AL1: { allegroId: "rates-1" } },
        returnPolicy: { AL1: "return-1" },
        impliedWarranty: { AL1: "implied-1" },
        availability: stock("2", "0"),
        allegroOffersIds: { AL1: { "38": "old-38" } },
      }),
    );

    const result = await setAvailabilityAsVerified({
      offerId,
      availability: stock("2", "3"),
    });

    expect(result).toMatchObject({ ok: true, data: { warnings: [] } });
    const product = await readProduct(productId);
    expect(product?.creationStage).toBe(creationStage);
    expect(product?.offersIds ?? {}).toEqual({});
  }
});

it("'Popraw' and 'Ponów' publish the corrected product, also in our offer", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  fake.refusedOffers.add(`${TITLES[BLACK]} 38`);
  const { actionId } = await post(productId, { availability: stock("1", "0") });
  await runPublication(actionId);
  const [item] = await readItems(actionId);
  expect(item).toMatchObject({ state: "data_error", reason: "Odmowa" });

  await adminDB
    .collection("products")
    .doc(productId)
    .update({
      editedPhotos: [{ colorVariantName: BLACK, filePath: "products/new.jpg" }],
    });
  fake.refusedOffers.clear();
  await retryItems(anna, { actionId, keys: [item.key] });
  await runPublication(actionId);

  expect((await readSummary(actionId))?.state).toBe("succeeded");
  expect((await readOffers(productId))[BLACK].thumbnail).toContain("new.jpg");
});

it("a title corrected in the offer editor creates the first offer and puts the model in the shop", async () => {
  const productId = await seedModel({ colorVariants: [{ color: BLACK }] });
  fake.refusedOffers.add(`${TITLES[BLACK]} 38`);
  const { actionId } = await post(productId, { availability: stock("1", "0") });
  await runPublication(actionId);
  expect((await readProduct(productId))?.creationStage).toBe("postOffer");

  const offer = (await readOffers(productId))[BLACK];
  const { sellingPrices, shippingRates, returnPolicy, impliedWarranty } =
    formValues();
  const edited = await asRole("ADMIN", () =>
    editOfferAction({
      offerId: offer.id,
      title: "Sneakersy Marka poprawione",
      sellingPrices,
      shippingRates,
      returnPolicy,
      impliedWarranty,
    }),
  );

  expect(edited).toMatchObject({ ok: true, data: { warnings: [] } });
  expect(await readProduct(productId)).toMatchObject({
    creationStage: "done",
    offersIds: { [BLACK]: offer.id },
  });
  await retryItems(anna, { actionId, keys: [`${offer.id}:38`] });
  await runPublication(actionId);
  expect((await readSummary(actionId))?.state).toBe("succeeded");
  expect(fake.allegroOffers.size).toBe(1);
});

it("a refusal leads to the screen with the wrong field, and no answer stays unknown", async () => {
  const productId = await seedModel();
  const sizingTableId = (await readProduct(productId))?.sizingTableId;
  const product = "productSet[0].product";
  const cases: [path: string, href: string, message?: string, user?: string][] =
    [
      [`${product}.name`, "offers/offer-1"],
      [
        `${product}.parameters`,
        "offers/offer-1",
        "Product name must have 3 words",
      ],
      [`${product}.parameters`, `products/parameters/${productId}`],
      [
        `${product}.parameters`,
        `sizing-tables/${sizingTableId}`,
        "",
        "Wartość parametru Rozmiar spoza listy",
      ],
      [`${product}.images`, `products/images/${productId}`],
      ["images", `products/images/${productId}`],
      ["sizeTable", `sizing-tables/${sizingTableId}`],
      [
        "productSet[0].responsibleProducer.name",
        `products/parameters/${productId}`,
      ],
      ["description.sections[0].items", `products/description/${productId}`],
      ["sellingMode.price.amount", "offers/offer-1"],
      ["afterSalesServices.returnPolicy", "offers/offer-1"],
    ];
  const map = (error: unknown) =>
    toItemError(error, { offerId: "offer-1", productId });
  for (const [path, href, message = "", userMessage = "Błąd"] of cases) {
    const error = new AllegroError("Odmowa", 422, [
      { code: "X", message, userMessage, path },
    ]);
    expect(await map(error)).toMatchObject({
      name: "DataError",
      reason: userMessage,
      fix: { href: `/admin-panel/${href}` },
    });
  }

  // A draft of the new process: its card, with the only field to correct.
  const inCard = async (path: string, colors?: string[]) => {
    const error = new AllegroError("Odmowa", 422, [
      { code: "X", message: "", userMessage: "Błąd", path },
    ]);
    const model = { offerId: "offer-1", productId, draftId: "draft-1", colors };
    const mapped = (await toItemError(error, model)) as DataError;
    return mapped.fix?.href;
  };
  const card = "/admin-panel/drafts/draft-1";
  expect(await inCard(`${product}.name`)).toBe(
    `${card}?stage=titles&fix=title%3Aoffer-1`,
  );
  expect(await inCard(`${product}.parameters`)).toBe(
    `${card}?stage=parameters&fix=categoryId`,
  );
  expect(await inCard("sellingMode.price.amount")).toBe(
    `${card}?stage=publish&fix=all`,
  );
  // A draft with new colors does not own the data of the model.
  expect(await inCard(`${product}.parameters`, [BLACK])).toBe(
    `/admin-panel/products/parameters/${productId}`,
  );

  for (const status of [401, 429]) {
    expect(await map(new AllegroError("Odmowa", status))).toMatchObject({
      name: "RetryableError",
    });
  }
  for (const status of [0, 408, 503]) {
    const error = new AllegroError("Brak odpowiedzi", status);
    expect(await map(error)).toBe(error);
  }
});

it("a new color of a model in the shop joins it with its first Allegro offer, also after an interruption", async () => {
  const productId = await seedModel({
    creationStage: "done",
    offersIds: { [BLACK]: "black" },
    SKU: { [BLACK]: "AAAA" },
  });
  const offer = (colorVariantName: string, SKU: string) =>
    buildOffer({
      productId,
      colorVariantName,
      SKU,
      title: TITLES[colorVariantName],
      availability: stock("0", "0"),
      sellingPrices: { AL1: "199.00", DTC: "199.00" },
      shippingRates: { AL1: { allegroId: "shipping-1" } },
      returnPolicy: { AL1: "returns-1" },
      impliedWarranty: { AL1: "implied-1" },
    });
  const save = (id: string, data: object) =>
    adminDB.collection("offers").doc(id).set(data);
  await save("black", offer(BLACK, "AAAA"));
  await save("white", offer(WHITE, "BBBB"));
  // A second document of a color that has an offer in the shop.
  await save("stray", offer(BLACK, "CCCC"));

  for (const offerId of ["white", "stray"]) {
    const result = await setAvailabilityAsVerified({
      offerId,
      availability: stock("1", "0"),
    });
    expect(result).toEqual({ ok: true, data: { warnings: [] } });
  }
  const joined = { [BLACK]: "black", [WHITE]: "white" };
  expect((await readProduct(productId))?.offersIds).toEqual(joined);
  expect((await readProduct(productId))?.SKU?.[WHITE]).toBe("BBBB");

  // The call ended after the offer and before the product.
  const product = adminDB.collection("products").doc(productId);
  await product.update({ offersIds: { [BLACK]: "black" } });
  await setAvailabilityAsVerified({
    offerId: "white",
    availability: stock("2", "0"),
  });
  expect((await readProduct(productId))?.offersIds).toEqual(joined);
});

it("a responsible producer that is not on the Allegro account is a warning", async () => {
  const productId = await seedModel({
    responsibleProducer: { AL1: "Nieznany" },
  });

  const { result } = await post(productId);

  expect(result).toMatchObject({
    ok: true,
    data: { warnings: [expect.stringContaining("Nieznany")] },
  });
});

it("a form opened before a new color was published does not take that color out of the shop", async () => {
  const productId = await seedModel();
  const { actionId } = await post(productId, { availability: stock("1", "0") });
  await runPublication(actionId);
  const product = await readProduct(productId);
  const [oldColor] = product?.colorVariants ?? [];
  const oldPhotos = product?.editedPhotos?.filter(
    ({ colorVariantName }) => colorVariantName === BLACK,
  );

  await saveParameters(productId, { colorVariants: [oldColor] });
  await asRole("ADMIN", () =>
    saveProductDescriptionAction({
      productId,
      description: product?.description ?? [],
      photos: oldPhotos ?? [],
    }),
  );

  const saved = await readProduct(productId);
  expect(saved?.colorVariants).toEqual(product?.colorVariants);
  expect(saved?.editedPhotos).toHaveLength(product?.editedPhotos?.length ?? 0);
});

it("two new colors that reach the shop at the same moment both stay there", async () => {
  const productId = await seedModel();
  await post(productId, { availability: stock("1", "0") });

  await Promise.all(
    [BLACK, WHITE].map((name) =>
      withRequest({}, () => publishModel({ productId, colors: [name] })),
    ),
  );

  const offers = await readOffers(productId);
  expect(await readProduct(productId)).toMatchObject({
    creationStage: "done",
    offersIds: { [BLACK]: offers[BLACK].id, [WHITE]: offers[WHITE].id },
    SKU: { [BLACK]: offers[BLACK].SKU, [WHITE]: offers[WHITE].SKU },
  });
});
