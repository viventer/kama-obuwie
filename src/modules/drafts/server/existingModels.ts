import "server-only";

import { getImageUrl } from "@/lib/image-url";
import type { LegacyProduct } from "@/modules/catalog/legacy-schemas";
import type { Product } from "@/modules/catalog/schemas";
import { adminDB } from "@/server/firebase";
import { type ColorFields, variantName } from "../colors";
import { type ExistingModel, isNoBrand, modelKey } from "../modelKey";
import type { ProductDraftWithId } from "../schemas";
import { draftOf, drafts } from "./store";

type PublishedModel = Pick<
  Product,
  | "brand"
  | "manufacturerCode"
  | "colorVariants"
  | "offersIds"
  | "responsibleProducer"
  | "editedPhotos"
> & { id: string; createdAt: number };

/** Shoes in the shop. A product without an offer yet is not one: its draft is the model. */
async function readPublishedModels(): Promise<PublishedModel[]> {
  const { docs } = await adminDB
    .collection("products")
    .where("creationStage", "==", "done")
    .select(
      "productType",
      "brand",
      "manufacturerCode",
      "colorVariants",
      "offersIds",
      "responsibleProducer",
      "editedPhotos",
    )
    .get();
  return docs
    .filter((doc) => doc.get("productType") === "obuwie")
    .map((doc) => ({
      ...(doc.data() as Product),
      id: doc.id,
      createdAt: doc.createTime.toMillis(),
    }));
}

const keyOf = (model: { brand?: string; manufacturerCode?: string }) =>
  // A product saved with the text of the old switch is a model without a brand.
  modelKey(
    isNoBrand(model.brand ?? "") ? "" : (model.brand ?? ""),
    model.manufacturerCode ?? "",
  );

const colorOf = ({ color, shade, additionalColor }: ColorFields) => ({
  color,
  shade,
  additionalColor,
});

export type OpenModels = {
  /** The products and drafts with the key, without pictures: what the rules of the import need. */
  existing(key: string): ExistingModel[];
  /** Every draft with one of the keys. */
  drafts: ProductDraftWithId[];
  /** All published shoes, not only the ones with the keys. */
  products: PublishedModel[];
};

/**
 * The models that are in the shop or in work, with one of the keys (`modelKey`).
 *
 * With a transaction the drafts are read by a query of it, so a draft with the same key that somebody else makes at the
 * same moment makes one of the two transactions run again (K6). The products are read after the drafts and without a
 * lock, because sales write them all the time: a model gets its product before its draft goes, so it is always in one
 * of the two.
 */
export async function readOpenModels(
  keys: string[],
  transaction?: FirebaseFirestore.Transaction,
): Promise<OpenModels> {
  const found = await Promise.all(
    [...new Set(keys)].map((key) => {
      const query = drafts().where("modelKey", "==", key);
      return transaction ? transaction.get(query) : query.get();
    }),
  );
  const allDrafts = found.flatMap(({ docs }) => docs.map(draftOf));
  const products = await readPublishedModels();

  /** The product of a draft whose publication has made an offer. */
  const productOf = (draft: ProductDraftWithId | undefined) => {
    const product = products.find(
      ({ id }) => id === draft?.publication?.productId,
    );
    return draft?.colors.some(
      (color) => product?.offersIds?.[variantName(color)],
    )
      ? product
      : undefined;
  };
  const modelIdOf = ({ id, addsColorTo, waitsForDraft }: ProductDraftWithId) =>
    addsColorTo ??
    productOf(allDrafts.find((other) => other.id === waitsForDraft))?.id ??
    waitsForDraft ??
    id;

  return {
    drafts: allDrafts,
    products,
    existing: (key) => [
      ...products
        .filter((product) => keyOf(product) === key)
        .map(
          (product): ExistingModel => ({
            kind: "product",
            id: product.id,
            modelId: product.id,
            brand: product.brand ?? "",
            manufacturerCode: product.manufacturerCode,
            colors: (product.colorVariants ?? []).map(colorOf),
            imageUrl: null,
          }),
        ),
      ...allDrafts
        .filter((draft) => draft.modelKey === key && !productOf(draft))
        .map(
          (draft): ExistingModel => ({
            kind: "draft",
            id: draft.id,
            modelId: modelIdOf(draft),
            brand: draft.brand,
            manufacturerCode: draft.manufacturerCode,
            colors: draft.colors.map(colorOf),
            imageUrl: null,
          }),
        ),
    ],
  };
}

/** Products made from old Allegro offers: one for each color. Only for a warning. */
export async function readLegacyModels(key: string): Promise<ExistingModel[]> {
  const { docs } = await adminDB
    .collection("legacyProducts")
    .select(
      "brand",
      "manufacturerCode",
      "colorVariants",
      "colorVariantName",
      "imagesUrls",
    )
    .get();
  return docs
    .map((doc) => ({ ...(doc.data() as LegacyProduct), id: doc.id }))
    .filter((product) => keyOf(product) === key)
    .map((product) => ({
      kind: "legacy",
      id: product.id,
      modelId: product.id,
      brand: product.brand ?? "",
      manufacturerCode: product.manufacturerCode ?? "",
      colors:
        product.colorVariants?.map(colorOf) ??
        (product.colorVariantName ? [{ color: product.colorVariantName }] : []),
      imageUrl: Object.values(product.imagesUrls ?? {}).flat()[0] ?? null,
    }));
}

export const imageOfProduct = ({
  editedPhotos,
}: PublishedModel): string | null => {
  const path = editedPhotos?.[0]?.filePath;
  return path ? getImageUrl(path) : null;
};

/** The producer of the newest model of the brand. */
export const lastProducerOf = (
  brand: string,
  products: PublishedModel[],
): string | undefined =>
  products
    // The same rule as for whole models; the code is only there to have one.
    .filter(
      (product) => modelKey(product.brand ?? "", "x") === modelKey(brand, "x"),
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .find(({ responsibleProducer }) => responsibleProducer?.AL1)
    ?.responsibleProducer?.AL1;
