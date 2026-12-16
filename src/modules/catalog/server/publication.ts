import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { invalidateSearchIndex } from "@/server/storefront-cache";
import { getColorVariantName } from "../colorVariants";
import { type Product, ProductPartialSchema, ProductSchema } from "../schemas";

/*
 * The product of a model that is being published from a draft. Every function can be repeated after an interruption,
 * and none changes what the shop already sells.
 */

const productRef = (id: string) => adminDB.collection("products").doc(id);

/** Firestore refuses `undefined`. */
const toDocument = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Creates the product under the given id, or replaces it. One that is in the shop already stays as it is. */
export async function saveUnpublishedProduct(
  actor: Actor,
  id: string,
  product: Product,
): Promise<void> {
  authorize(actor, "panel.access");
  if (!ProductSchema.safeParse(product).success)
    throw new AppError("INVALID", "Nieprawidłowe dane: produkt.");
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef(id));
    if (doc.get("creationStage") === "done") return;
    transaction.set(productRef(id), toDocument(product));
  });
  await invalidateSearchIndex();
}

/**
 * Puts the product in the shop with the offers of these colors. The offers of other colors stay: two drafts may add a
 * color each to one model at the same moment.
 */
export async function putOffersInShop(
  actor: Actor,
  id: string,
  added: Required<Pick<Product, "offersIds" | "SKU">>,
): Promise<void> {
  authorize(actor, "panel.access");
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef(id));
    if (!doc.exists) throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
    const { offersIds, SKU } = doc.data() as Product;
    transaction.update(doc.ref, {
      offersIds: { ...offersIds, ...added.offersIds },
      SKU: { ...SKU, ...added.SKU },
      creationStage: "done",
    });
  });
  await invalidateSearchIndex();
}

type Colors = Required<
  Pick<Product, "colorVariants" | "rawPhotos" | "editedPhotos">
>;

/** The product without the colors of these names that have no offer in the shop yet. */
function withoutNewColors(
  product: Product,
  names: string[],
): Colors & { isNew: (name: string | undefined) => boolean } {
  const isNew = (name: string | undefined) =>
    name !== undefined && names.includes(name) && !product.offersIds?.[name];
  const keeps = ({ colorVariantName }: { colorVariantName?: string }) =>
    !isNew(colorVariantName);
  return {
    isNew,
    colorVariants: (product.colorVariants ?? []).filter(
      (color) => !isNew(getColorVariantName(color)),
    ),
    rawPhotos: (product.rawPhotos ?? []).filter(keeps),
    editedPhotos: (product.editedPhotos ?? []).filter(keeps),
  };
}

/**
 * Adds new colors with their photos after the ones the product has. A color added by an earlier try is replaced, and
 * one with an offer in the shop stays as it is.
 */
export async function putProductColors(
  actor: Actor,
  id: string,
  added: Colors,
): Promise<void> {
  authorize(actor, "panel.access");
  if (!ProductPartialSchema.safeParse(added).success)
    throw new AppError("INVALID", "Nieprawidłowe dane: kolory produktu.");
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef(id));
    if (!doc.exists) throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
    const { isNew, ...others } = withoutNewColors(
      doc.data() as Product,
      added.colorVariants.map(getColorVariantName),
    );
    transaction.update(
      doc.ref,
      toDocument({
        colorVariants: [
          ...others.colorVariants,
          ...added.colorVariants.filter((color) =>
            isNew(getColorVariantName(color)),
          ),
        ],
        rawPhotos: [
          ...others.rawPhotos,
          ...added.rawPhotos.filter((photo) => isNew(photo.colorVariantName)),
        ],
        editedPhotos: [
          ...others.editedPhotos,
          ...added.editedPhotos.filter((photo) =>
            isNew(photo.colorVariantName),
          ),
        ],
      }),
    );
  });
  await invalidateSearchIndex();
}

/** Takes back `putProductColors`. */
export async function removeProductColors(
  actor: Actor,
  id: string,
  names: string[],
): Promise<void> {
  authorize(actor, "panel.access");
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef(id));
    if (!doc.exists) return;
    const { isNew: _, ...left } = withoutNewColors(
      doc.data() as Product,
      names,
    );
    transaction.update(doc.ref, left);
  });
  await invalidateSearchIndex();
}

/** Takes back `saveUnpublishedProduct`. A product that is in the shop stays. */
export async function deleteUnpublishedProduct(
  actor: Actor,
  id: string,
): Promise<void> {
  authorize(actor, "panel.access");
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef(id));
    if (!doc.exists || doc.get("creationStage") === "done") return;
    transaction.delete(doc.ref);
  });
  await invalidateSearchIndex();
}
