import "server-only";

import type { ProductWithId } from "@/modules/catalog/schemas";
import {
  getSizingTable,
  requireProduct,
} from "@/modules/catalog/server/queries";
import { getOffer } from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { JoinModel } from "../action-schemas";
import { variantName } from "../colors";
import { findJoinProblems } from "../importRules";
import { type ExistingModel, modelKey } from "../modelKey";
import {
  DRAFT_STAGES,
  type DraftOfferSettings,
  type DraftStage,
  type ProductDraftWithId,
} from "../schemas";
import { stagesStillDone } from "../stages";
import { joinColors } from "../transitions";
import type { SavedDraft } from "../types";
import { draftIsGone, readContext, requireNobodyElse } from "./drafts";
import {
  imageOfProduct,
  readLegacyModels,
  readOpenModels,
} from "./existingModels";
import { inheritedFrom } from "./inherited";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { withUrls } from "./storage";
import { draftOf, draftPhotos, drafts, readPhotos } from "./store";
import { isRepeated, savedOf, setDraft, written } from "./writes";

// The lock, `saveVerdict`, `lastSaveId` and the codes of refusals work as in `drafts.ts`.

/**
 * Models with the same `modelKey` in `productDrafts`, `products` and `legacyProducts`. Reads only the brand, the code,
 * the colors and one photo of each. Gives the product and all drafts that add colors to it, also the ones that wait.
 * Drafts whose publication made an offer are left out: their product is there.
 */
export async function findExistingModels(
  actor: Actor,
  { brand, manufacturerCode }: { brand: string; manufacturerCode: string },
): Promise<ExistingModel[]> {
  authorize(actor, "panel.access");
  const key = modelKey(brand, manufacturerCode);
  if (!key) return [];
  const [models, legacy] = await Promise.all([
    readOpenModels([key]),
    readLegacyModels(key),
  ]);
  const firstPhotoOf = (draftId: string) =>
    models.drafts
      .find(({ id }) => id === draftId)
      ?.colors.flatMap(({ photoIds }) => photoIds)[0];
  const open = models.existing(key);
  const photos = await readPhotos(
    open.flatMap(({ kind, id }) =>
      kind === "draft" ? (firstPhotoOf(id) ?? []) : [],
    ),
  );
  const imageOf = async ({ kind, id }: ExistingModel) => {
    if (kind === "product") {
      const product = models.products.find((other) => other.id === id);
      return product ? imageOfProduct(product) : null;
    }
    const photo = photos.get(firstPhotoOf(id) ?? "");
    return photo ? (await withUrls(photo)).thumbUrl : null;
  };
  return [
    ...(await Promise.all(
      open.map(async (model) => ({ ...model, imageUrl: await imageOf(model) })),
    )),
    ...legacy,
  ];
}

/**
 * "Dołącz jako nowy kolor" in Dane podstawowe (spec points 16 and 17). One transaction: it reads the draft and, by a
 * query of the transaction, the drafts with its `modelKey` (K6), finds the target among them and refuses with INVALID
 * when it is gone, `findJoinProblems` finds anything or a color put aside waits for the draft.
 *
 * - product: the draft becomes a draft with new colors of the product, in place (`newColorsOf` of the old import);
 * - draft: its colors join the target with `joinColors`, all its photo documents move there and it is deleted.
 *
 * The changed draft gets `lastSaveId` = `saveId`, so a repeated call finds it by it, also when the source is gone.
 */
export async function joinModel(
  actor: Actor,
  input: JoinModel,
): Promise<SavedDraft & { draftId: string }> {
  authorize(actor, "panel.access");
  const { draftId, target, saveId } = input;
  const answer = (draft: ProductDraftWithId) => ({
    ...savedOf(draft),
    draftId: draft.id,
  });
  await requireLock(actor, draftId, input.windowId);
  return adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(drafts().doc(draftId));
    if (!doc.exists) {
      const { docs } = await transaction.get(
        drafts().where("lastSaveId", "==", saveId),
      );
      if (docs.length === 0) throw draftIsGone();
      return answer(draftOf(docs[0]));
    }
    const draft = draftOf(doc);
    if (isRepeated(draft, input, "model")) return answer(draft);
    await requireNotPublished(draft);
    if (!draft.modelKey)
      throw new AppError("INVALID", "Brakuje: kod producenta.");

    const [models, waiting] = await Promise.all([
      readOpenModels([draft.modelKey], transaction),
      transaction.get(drafts().where("waitsForDraft", "==", draft.id)),
    ]);
    const existing = models.existing(draft.modelKey);
    const model = existing.find(
      ({ kind, id }) => kind === target.kind && id === target.id,
    );
    if (!model)
      throw new AppError(
        "INVALID",
        "Wybranego modelu już nie ma. Odśwież stronę.",
      );
    const problems = findJoinProblems(draft, model, existing);
    if (problems.length > 0)
      throw new AppError(
        "INVALID",
        `Nie można dołączyć: ${problems.join("; ")}.`,
      );
    if (!waiting.empty)
      throw new AppError(
        "INVALID",
        `Na ten model czeka odłożony kolor: ${waiting.docs
          .flatMap((other) => draftOf(other).colors.map(variantName))
          .join(", ")}. Najpierw go usuń.`,
      );

    if (target.kind === "product") {
      const joined = await newColorsOf(
        actor,
        draft,
        await requireProduct(actor, target.id),
      );
      const next = { ...joined, ...written(actor, draft, saveId) };
      setDraft(transaction, next);
      return answer(next);
    }

    const into = models.drafts.find(({ id }) => id === target.id);
    if (!into) throw draftIsGone();
    await requireJoinable(actor, into);
    const { sizingTableId } = into.basics;
    const joined = joinColors(
      into,
      // The target has its own stock, and a new color goes to "colorsToCheck" in Dane podstawowe.
      draft.colors.map(({ stock: _, ...color }) => color),
      {
        sizingTable: sizingTableId
          ? await getSizingTable(actor, sizingTableId)
          : null,
        // Joining always takes back "Gotowe" in Zdjęcia, so nothing looks at the photos, and it changes no parameter:
        // null keeps that stage as it is without asking Allegro in a transaction.
        photos: {},
        requiredParameters: null,
      },
    );
    // Also the removed ones, so none stays with a draft that is gone.
    const photos = await transaction.get(
      draftPhotos().where("draftId", "==", draft.id),
    );

    // Only writes from here.
    const next = { ...joined, ...written(actor, into, saveId) };
    setDraft(transaction, next);
    const updatedAt = new Date().toISOString();
    for (const photo of photos.docs)
      transaction.update(photo.ref, { draftId: into.id, updatedAt });
    transaction.delete(doc.ref);
    return answer(next);
  });
}

/**
 * The draft with only new colors of a published model: brand and code with its spelling, everything else from it, the
 * prices its first ones (spec §3). Colors, photos and titles stay; the stock starts again, because the sizes are the
 * ones of the model's table.
 */
async function newColorsOf(
  actor: Actor,
  draft: ProductDraftWithId,
  product: ProductWithId,
): Promise<ProductDraftWithId> {
  const {
    descriptionBasis: _basis,
    descriptionFacts: _facts,
    separateModelKey: _separate,
    ...rest
  } = draft;
  const brand = product.brand ?? "";
  const joined: ProductDraftWithId = {
    ...rest,
    brand,
    manufacturerCode: product.manufacturerCode,
    modelKey: modelKey(brand, product.manufacturerCode) ?? draft.modelKey,
    addsColorTo: product.id,
    colors: draft.colors.map(({ stock: _, ...color }) => color),
    basics: {
      purchasePrice: product.purchasePrice ?? null,
      suggestedPrice: product.suggestedPrice ?? null,
      sizingTableId: product.sizingTableId,
      stockPerColor: false,
      stock: {},
    },
    ...inheritedFrom(product),
    offerSettings: await firstOfferSettings(actor, product),
    colorsToCheck: {},
  };
  // Both are inherited, so nobody can click "Gotowe" there. Dane podstawowe drops by itself: the stock is empty.
  const done = new Set<DraftStage>([
    ...draft.doneStages,
    "parameters",
    "description",
  ]);
  const withDone = {
    ...joined,
    doneStages: DRAFT_STAGES.filter((stage) => done.has(stage)),
  };
  return {
    ...withDone,
    doneStages: stagesStillDone(
      withDone,
      await readContext(actor, withDone, { withParameters: false }),
    ),
  };
}

async function firstOfferSettings(
  actor: Actor,
  { offersIds }: ProductWithId,
): Promise<DraftOfferSettings> {
  const [offerId] = Object.values(offersIds ?? {});
  // An old product has a list here.
  const offer =
    typeof offerId === "string" ? await getOffer(actor, offerId) : null;
  const priceOf = (channel: "AL1" | "DTC") => {
    const price = offer?.initialSellingPrices?.[channel] ?? "";
    return /^\d+(\.\d{1,2})?$/.test(price) ? price : null;
  };
  return {
    prices: { AL1: priceOf("AL1"), DTC: priceOf("DTC") },
    shippingRateId: offer?.shippingRates?.AL1?.allegroId,
    returnPolicyId: offer?.returnPolicy?.AL1,
    impliedWarrantyId: offer?.impliedWarranty?.AL1,
    warrantyId: offer?.warranty?.AL1,
    addToMerchantCenter: true,
  };
}

/** Another window edits it, or it was sent to publication: its product and SKUs have the colors already. */
async function requireJoinable(
  actor: Actor,
  target: ProductDraftWithId,
): Promise<void> {
  await requireNotPublished(target, "INVALID");
  if (target.publication)
    throw new AppError(
      "INVALID",
      `${target.brand} ${target.manufacturerCode} był już wysyłany do wystawienia, więc nie można dołączyć do niego koloru. Dokończ wystawienie i dołącz kolor do wystawionego modelu.`,
    );
  await requireNobodyElse(actor, [target]);
}
