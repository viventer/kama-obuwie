import { beforeEach, expect, it, vi } from "vitest";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import {
  createDraftAsAdmin,
  postOfferAsAdmin,
  readStored,
  runPublication,
} from "../../drivers/offers";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildProduct } from "../../fixtures/product";
import {
  seedCategory,
  seedProduct,
  seedSizingTable,
} from "../../fixtures/seed";

/**
 * The shape of a publication, recorded from `postOffer` before it became a background action (F1, criterion K24). The
 * file next to this test is that record: do not update it to make a change pass.
 *
 * Only these differences are allowed (spec F1 §7), and none of them shows in this model, where every size has stock:
 * - sizes with stock 0 get no request,
 * - every color has its own `availability`,
 * - ids are saved after each offer, `offersIds`, `SKU` and `creationStage` once after the first one, a SKU is given
 *   once. The documents at the end are the same,
 * - requests in a different order, and reads that look for an existing offer.
 */
const RECORD = "./publication-shape.snap";

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await connectFakeAllegro();
});

const COLORS = [
  { color: "czarny", additionalColor: "biały" },
  { color: "beżowy", shade: "piaskowy" },
];
const [BLACK, SAND] = ["czarny-biały", "piaskowy"];

async function seedModel(): Promise<string> {
  const photo = (colorVariantName: string, n: number) => ({
    colorVariantName,
    filePath: `products/${colorVariantName}-${n}.jpg`,
  });
  return seedProduct(
    buildProduct({
      id: "model",
      creationStage: "postOffer",
      colorVariants: COLORS,
      categoryId: await seedCategory(buildCategory({ id: "category" })),
      sizingTableId: await seedSizingTable(
        buildSizingTable({
          id: "sizing",
          allegroId: "size-table-1",
          insoleLengths: [
            { size: "36-37", insoleLength: 23.5 },
            { size: "38", insoleLength: 24.5 },
          ],
        }),
      ),
      responsibleProducer: { AL1: "Producent" },
      parameters: { required: { Marka: "inna" }, optional: {} },
      editedPhotos: [
        photo(BLACK, 1),
        { ...photo(BLACK, 2), isAiCoCreated: true },
        photo(SAND, 1),
        photo(SAND, 2),
      ],
      description: [
        {
          elementsTypes: ["image", "text"],
          elements: [
            { image: "2" },
            {
              content:
                "<p><strong>{marka} {kod producenta}</strong> {kolor}, {rozmiar}, {długość wkładki}</p>",
            },
          ],
        },
        {
          elementsTypes: ["text", "image"],
          elements: [{ content: "{rozmiarówka}" }, { image: "rozmiarówka" }],
        },
      ],
    }),
  );
}

/** Publishes the model the way the panel does. */
async function publish(productId: string): Promise<void> {
  const draft = await createDraftAsAdmin(productId);
  if (!draft.ok) throw new Error(draft.error.message);
  const actionId = crypto.randomUUID();
  const posted = await postOfferAsAdmin({
    actionId,
    offerId: draft.data.offerId,
    values: {
      title: {
        [BLACK]: "Sneakersy Marka czarno białe",
        [SAND]: "Sneakersy Marka piaskowe",
      },
      sellingPrices: { DTC: "199.00", AL1: "219.00", POS: "189.00" },
      shippingRates: { AL1: { allegroId: "rates-1" } },
      returnPolicy: { AL1: "return-1" },
      impliedWarranty: { AL1: "implied-1" },
      warranty: { AL1: "warranty-1" },
      availability: { "36-37": { value: "1" }, "38": { value: "2" } },
      // Merchant Center has no keys here: the entry fails, but its title stays in the offer.
      addToMerchantCenter: true,
      merchantCenterTitle: {
        [BLACK]: "Sneakersy Marka do sklepu",
        [SAND]: "Sneakersy Marka piaskowe",
      },
    },
  });
  expect(posted).toMatchObject({ ok: true });
  await runPublication(actionId);
}

it("a published model sends the same offers and saves the same documents as before", async () => {
  const productId = await seedModel();

  await publish(productId);

  const product = await readStored<ProductWithId>("products", productId);
  const offers = await adminDB.collection("offers").get();
  const requests = fake.requests
    .filter(({ method, url }) => method === "POST" && url.startsWith("/sale/"))
    .map(({ url, body }) => ({ url, body }));
  const byName = (item: unknown) => JSON.stringify(item);
  const record = {
    requests: requests.sort((a, b) => byName(a).localeCompare(byName(b))),
    product,
    offers: Object.fromEntries(
      offers.docs.map((doc) => [doc.get("colorVariantName"), doc.data()]),
    ),
  };

  // Random ids, dates and the test project become names, so the record shows where each of them goes.
  let text = JSON.stringify(sortKeys(record), null, 2);
  for (const [name, id] of Object.entries(product?.offersIds ?? {})) {
    text = text.replaceAll(id, `<offer ${name}>`);
  }
  for (const [name, SKU] of Object.entries(product?.SKU ?? {})) {
    text = text.replaceAll(SKU, `<SKU ${name}>`);
  }
  text = text.replaceAll(/demo-kama-s\d+-w\d+/g, "<project>");
  text = text.replace(/"\d{4}-\d{2}-\d{2}T[^"]+"/g, '"<date>"');
  await expect(`${text}\n`).toMatchFileSnapshot(RECORD);
});

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, sortKeys(item)]),
  );
}
