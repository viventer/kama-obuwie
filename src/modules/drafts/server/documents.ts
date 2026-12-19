import "server-only";

import type { EditedPhoto, RawPhoto } from "@/modules/catalog/schemas";
import { getCategory } from "@/modules/catalog/server/queries";
import {
  deleteUnpublishedProduct,
  putProductColors,
  removeProductColors,
  saveUnpublishedProduct,
} from "@/modules/catalog/server/service";
import { getOffer } from "@/modules/offers/server/queries";
import {
  discardModelOffers,
  prepareModelOffers,
} from "@/modules/offers/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  personOf,
  resolveReplacedAction,
} from "@/server/background-actions/service";
import { AppError, logError } from "@/server/errors";
import { adminStorage } from "@/server/firebase";
import { variantName } from "../colors";
import { PUBLICATION_REFUSALS, publicationState } from "../publicationState";
import type {
  DraftColor,
  DraftPhotoWithId,
  DraftPublication,
  ProductDraftWithId,
} from "../schemas";
import { draftPrices, merchantTitleOf, stockOf } from "../stages";
import { readPublication } from "./publicationView";
import { usedPathOf } from "./storage";
import { readDraft, readPhotos } from "./store";

/*
 * The documents of a draft in `products` and `offers` and the copies of its photos, under the ids in `publication`.
 * Before the first offer they are made from the draft again as many times as needed.
 */

type PublishedDraft = ProductDraftWithId & { publication: DraftPublication };

type Copy = { from: string; to: string; isPublic: boolean };
export type PhotoCopies = {
  rawPhotos: RawPhoto[];
  editedPhotos: EditedPhoto[];
  files: Copy[];
};

const FOLDERS = ["raw-photos", "edited-photos"] as const;
const folderOf = (
  folder: (typeof FOLDERS)[number],
  productId: string,
  colorVariantName: string,
) => `products/${folder}/obuwie/${productId}/${colorVariantName}`;

const extensionOf = (path: string) => path.slice(path.lastIndexOf(".") + 1);

/**
 * The copy that the offers get of one version of a photo, or of the raw file. The name has the version in it, so a
 * repeated copy has the same address and a replaced photo a new one.
 */
export const editedPathOf = (
  productId: string,
  colorVariantName: string,
  { id, versionId, path }: { id: string; versionId?: string; path: string },
) =>
  `${folderOf("edited-photos", productId, colorVariantName)}/${versionId ? `${id}-${versionId}` : id}.${extensionOf(path)}`;

/**
 * Where the photos of the draft go, in the layout of every product. The raw file goes along for "Pobierz surowe
 * zdjęcia" (K36); an AI photo has none.
 */
export function copiesOf(
  productId: string,
  colors: Array<Pick<DraftColor, "color" | "photoIds">>,
  photos: Map<string, DraftPhotoWithId>,
): PhotoCopies {
  const copies: PhotoCopies = { rawPhotos: [], editedPhotos: [], files: [] };
  for (const color of colors)
    for (const id of color.photoIds) {
      const photo = photos.get(id);
      const used = photo && usedPathOf(photo);
      if (!used) throw new AppError("INVALID", "Zdjęcie modelu nie ma pliku.");
      const colorVariantName = variantName(color);
      const { rawPath, versionId, ai } = photo;
      const edited = editedPathOf(productId, colorVariantName, {
        id,
        versionId,
        path: used,
      });
      copies.files.push({ from: used, to: edited, isPublic: true });
      copies.editedPhotos.push({
        colorVariantName,
        filePath: edited,
        ...(ai ? { isAiCoCreated: true } : {}),
      });
      if (!rawPath) continue;
      const raw = `${folderOf("raw-photos", productId, colorVariantName)}/${id}.${extensionOf(rawPath)}`;
      copies.files.push({ from: rawPath, to: raw, isPublic: false });
      copies.rawPhotos.push({ colorVariantName, filePath: raw });
    }
  return copies;
}

const AT_ONCE = 10;

/** Byte for byte. The pictures of offers are public, the raw files are not. */
export async function copyFiles(files: Copy[]): Promise<void> {
  const bucket = adminStorage.bucket();
  for (let start = 0; start < files.length; start += AT_ONCE)
    await Promise.all(
      files
        .slice(start, start + AT_ONCE)
        .map(async ({ from, to, isPublic }) => {
          const target = bucket.file(to);
          await bucket.file(from).copy(target);
          if (isPublic) await target.makePublic();
        }),
    );
}

/** Copies of photos that an earlier try had. A failure leaves files that nothing points to. */
async function deleteOtherCopies(
  productId: string,
  names: string[],
  kept: string[],
): Promise<void> {
  const bucket = adminStorage.bucket();
  for (const folder of FOLDERS)
    for (const name of names) {
      const prefix = `${folderOf(folder, productId, name)}/`;
      const [files] = await bucket.getFiles({ prefix });
      await Promise.all(
        files
          .filter((file) => !kept.includes(file.name))
          .map((file) => file.delete({ ignoreNotFound: true })),
      );
    }
}

/**
 * Photos, then the product, then one offer per color, all from the draft. Only for a draft without an offer. Repeating
 * it gives the same documents, SKUs and files. Nothing here calls Allegro. A draft with new colors of a model changes
 * only these colors of its product. "kept": a publication of some color has started meanwhile, from a repeated click or
 * from "Ponów" in "Akcje w tle", and that color still has the data from before.
 */
export async function writeDocuments(
  actor: Actor,
  draft: PublishedDraft,
): Promise<"written" | "kept"> {
  authorize(actor, "panel.access");
  const { publication, colors, basics, offerSettings, addsColorTo } = draft;
  const { productId } = publication;
  const names = colors.map(variantName);
  const byName = <T>(read: (color: DraftColor) => T) =>
    Object.fromEntries(
      colors.map((color) => [variantName(color), read(color)]),
    );

  const copies = copiesOf(
    productId,
    colors,
    await readPhotos(colors.flatMap(({ photoIds }) => photoIds)),
  );
  await copyFiles(copies.files);

  const { rawPhotos, editedPhotos } = copies;
  const colorVariants = colors.map(({ color, shade, additionalColor }) => ({
    color,
    shade,
    additionalColor,
  }));
  if (addsColorTo)
    await putProductColors(actor, productId, {
      colorVariants,
      rawPhotos,
      editedPhotos,
    });
  else {
    const category = draft.categoryId
      ? await getCategory(actor, draft.categoryId)
      : null;
    await saveUnpublishedProduct(actor, productId, {
      // "" for a model without a brand: the offers and the shop leave it out.
      brand: draft.brand.trim(),
      manufacturerCode: draft.manufacturerCode.trim(),
      productType: "obuwie",
      samplePhoto: editedPhotos[0]?.filePath,
      rawPhotos,
      editedPhotos,
      colorVariants,
      parameters: draft.parameters,
      suggestedPrice: basics.suggestedPrice ?? 0,
      purchasePrice: basics.purchasePrice ?? 0,
      description: draft.description.map(({ row }) => row),
      features: draft.features,
      otherInfo: draft.otherInfo,
      rootCategory: category?.rootCategory,
      creationStage: "postOffer",
      categoryId: draft.categoryId,
      sizingTableId: basics.sizingTableId,
      responsibleProducer: draft.responsibleProducer
        ? { AL1: draft.responsibleProducer }
        : undefined,
    });
  }

  const { shippingRateId, returnPolicyId, impliedWarrantyId, warrantyId } =
    offerSettings;
  const prices = pricesOf(draft);
  const prepared = await prepareModelOffers(actor, {
    productId,
    ...(addsColorTo ? { colors: names } : {}),
    ids: byName(({ id }) => publication.offers[id]),
    values: {
      title: byName(({ title }) => title.trim()),
      sellingPrices: prices,
      shippingRates: { AL1: { allegroId: shippingRateId ?? "" } },
      returnPolicy: { AL1: returnPolicyId ?? "" },
      impliedWarranty: { AL1: impliedWarrantyId ?? "" },
      warranty: warrantyId ? { AL1: warrantyId } : {},
      availability: byName(({ stock }) => availabilityOf(draft, { stock })),
      addToMerchantCenter: offerSettings.addToMerchantCenter,
      merchantCenterTitle: byName((color) => merchantTitleOf(color).trim()),
    },
  });
  // Being published by now, so its files stay too.
  if (Object.values(prepared).some(({ isKept }) => isKept)) return "kept";
  await deleteOtherCopies(
    productId,
    names,
    copies.files.map(({ to }) => to),
  ).catch((error) => logError("drafts.deleteOtherCopies", error, productId));
  return "written";
}

/** As the offer forms write them: "199.00". */
export const pricesOf = (draft: ProductDraftWithId) => {
  const { AL1, DTC, POS } = draftPrices(draft);
  const format = (price: string | null) => Number(price).toFixed(2);
  return { AL1: format(AL1), DTC: format(DTC), POS: format(POS) };
};

const availabilityOf = (
  draft: ProductDraftWithId,
  color: Pick<DraftColor, "stock">,
) =>
  Object.fromEntries(
    Object.entries(stockOf(draft, color))
      .filter(([, pairs]) => pairs !== null)
      .map(([size, pairs]) => [size, { value: String(pairs) }]),
  );

/**
 * Takes back `writeDocuments` of a publication that made no offer: deletes our offers and the product, or takes the new
 * colors off the model, and settles the action, so its "Ponów" cannot publish data that the draft does not have any
 * more. The ids stay in the draft for the next "Wystaw". Refuses when an offer exists or may exist. Repeatable.
 */
export async function discardDocuments(
  actor: Actor,
  draft: ProductDraftWithId,
): Promise<void> {
  authorize(actor, "panel.access");
  const { publication, addsColorTo, colors } = draft;
  if (!publication) return;
  const { productId, offers, actionId } = publication;
  await discardModelOffers(actor, {
    productId,
    offerIds: Object.values(offers).map(({ offerId }) => offerId),
  });
  const names = colors
    .filter(({ id }) => offers[id])
    .map((color) => variantName(color));
  if (addsColorTo) await removeProductColors(actor, productId, names);
  else await deleteUnpublishedProduct(actor, productId);
  await deleteOtherCopies(productId, names, []).catch((error) =>
    logError("drafts.deleteOtherCopies", error, productId),
  );
  await resolveReplacedAction(actionId, await personOf(actor));
}

/**
 * For a change after a "Wystaw" that made nothing. The product and the offers still have the old data, and the action
 * can be repeated from "Akcje w tle", so both go. The next "Wystaw" makes them again with the same ids.
 */
export async function forgetFailedPublication(
  actor: Actor,
  draft: PublishedDraft,
): Promise<void> {
  const offers = await Promise.all(
    Object.values(draft.publication.offers).map(({ offerId }) =>
      getOffer(actor, offerId),
    ),
  );
  if (offers.some(Boolean)) await discardDocuments(actor, draft);
}

/**
 * Before another file of a photo is chosen, which is not a save of the draft. After the first offer the shop gets the
 * file with "Zapisz poprawkę", so nothing goes here.
 */
export async function preparePhotoChange(
  actor: Actor,
  { draftId }: Pick<DraftPhotoWithId, "draftId">,
): Promise<void> {
  const draft = draftId ? await readDraft(draftId) : null;
  if (!draft?.publication) return;
  const { publication } = draft;
  const state = publicationState(await readPublication(draft));
  if (state === "publishing")
    throw new AppError("CONFLICT", PUBLICATION_REFUSALS.publishing);
  if (state === null)
    await forgetFailedPublication(actor, { ...draft, publication });
}
