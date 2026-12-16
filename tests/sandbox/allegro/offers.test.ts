import { afterAll, expect, it, vi } from "vitest";
import { allegroRequest } from "@/integrations/allegro/client";
import type { ProductWithId } from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { adminDB } from "@/server/firebase";
import {
  expectListed,
  readSandboxOffer,
  removeSandboxOffers,
  sandboxSaleTerms,
  sandboxShoeCategory,
  uploadSandboxImage,
} from "../../drivers/integrations/allegro";
import { useEmulatorState } from "../../drivers/integrations/emulator";
import { sandboxDataPrefix } from "../../drivers/integrations/ids";
import {
  changePricesAsAdmin,
  deleteStoredOffer,
  publishModelAsAdmin,
  readStored,
  runPublication,
  setAvailabilityAsVerified,
  syncAllOffersAsAdmin,
} from "../../drivers/offers";
import { buildCategory, buildSizingTable } from "../../fixtures/category";
import { buildProduct } from "../../fixtures/product";
import {
  seedCategory,
  seedProduct,
  seedSizingTable,
} from "../../fixtures/seed";

// Allegro cannot download pictures from the storage emulator: the file path of a photo is already a public address, and
// the "how to choose a size" picture becomes the same one.
const picture = vi.hoisted(() => ({ url: "" }));
vi.mock("@/lib/image-url", () => ({ getImageUrl: () => picture.url }));

useEmulatorState({ allegroLease: true });

/** Any table of the test account: a model without one is refused. */
async function firstSizingTable(): Promise<string> {
  const { tables } = await allegroRequest<{ tables: { id: string }[] }>({
    path: "/sale/size-tables",
    errorMessage: "Sandbox sizing tables",
  });
  if (!tables[0]) throw new Error("The sandbox account has no sizing table");
  return tables[0].id;
}

const published: string[] = [];
afterAll(() => removeSandboxOffers(published));

// The sandbox does not know the value "brak" that the app sends for a variant without a second color.
const COLOR = { color: "czarny", additionalColor: "biały" };
const VARIANT = "czarny-biały";
const SAVED = { ok: true, data: { warnings: [] } };

it("publishes a product, changes its stock and price on Allegro, and the sync rebuilds a lost offer", async () => {
  const { producer, ...terms } = await sandboxSaleTerms();
  const { allegroCategoryId, parameters } = await sandboxShoeCategory();
  picture.url = await uploadSandboxImage();
  const productId = await seedProduct(
    buildProduct({
      creationStage: "postOffer",
      manufacturerCode: sandboxDataPrefix().slice(0, -1),
      categoryId: await seedCategory(buildCategory({ allegroCategoryId })),
      sizingTableId: await seedSizingTable(
        buildSizingTable({
          allegroId: await firstSizingTable(),
          insoleLengths: [
            { size: "41", insoleLength: 26.5 },
            { size: "42", insoleLength: 27 },
          ],
        }),
      ),
      responsibleProducer: { AL1: producer },
      parameters,
      colorVariants: [COLOR],
      editedPhotos: [{ colorVariantName: VARIANT, filePath: picture.url }],
      description: [
        {
          elementsTypes: ["text"],
          elements: [{ content: "<p>Rozmiar {rozmiar}</p>" }],
        },
      ],
    }),
  );
  const actionId = crypto.randomUUID();
  const posted = await publishModelAsAdmin({
    actionId,
    productId,
    values: {
      ...terms,
      title: { [VARIANT]: "Test integracji, nie kupować" },
      sellingPrices: { AL1: "219.00", DTC: "199.00", POS: "199.00" },
      availability: { "41": { value: "3" }, "42": { value: "1" } },
      addToMerchantCenter: false,
    },
  });
  await runPublication(actionId);
  const {
    docs: [{ id: offerId }],
  } = await adminDB
    .collection("offers")
    .where("productId", "==", productId)
    .get();
  const offer = await readStored<OfferWithId>("offers", offerId);
  const ids = offer?.allegroOffersIds?.AL1 ?? {};
  published.push(...Object.values(ids));

  expect(posted).toEqual(SAVED);
  expect(Object.keys(ids)).toEqual(["41", "42"]);
  const product = await readStored<ProductWithId>("products", productId);
  expect(product).toMatchObject({
    creationStage: "done",
    offersIds: { [VARIANT]: offerId },
  });

  const sizePrices = { "41": { value: "229.00" }, "42": { value: "229.00" } };
  expect(
    await setAvailabilityAsVerified({
      offerId,
      availability: { "41": { value: "5" }, "42": { value: "1" } },
    }),
  ).toEqual(SAVED);
  expect(
    await changePricesAsAdmin({
      offerId,
      AL1: "229.00",
      DTC: "199.00",
      POS: "199.00",
      sizePrices,
    }),
  ).toEqual(SAVED);
  expect(await readSandboxOffer(ids["41"])).toMatchObject({
    name: "Test integracji, nie kupować 41",
    external: { id: expect.stringContaining(`[${offer?.SKU}r41]`) },
    stock: { available: 5 },
    sellingMode: { price: { amount: "229.00" } },
  });

  await vi.waitFor(() => expectListed(Object.values(ids), "229.00"), {
    timeout: 60_000,
    interval: 5_000,
  });
  await deleteStoredOffer(offerId);
  await syncAllOffersAsAdmin();
  const rebuiltId = (await readStored<ProductWithId>("products", productId))
    ?.offersIds?.[VARIANT];
  const synced = await readStored<OfferWithId>("offers", rebuiltId ?? "-");
  expect(synced?.id).not.toBe(offerId);
  // Not the stock: publishing in the sandbox can hang, and the sync sets the stock of an inactive offer to zero.
  expect(synced).toMatchObject({
    allegroOffersIds: { AL1: ids },
    sellingPrices: { AL1: "229.0" },
    title: "Test integracji, nie kupować",
  });
}, 120_000);
