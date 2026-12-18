import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { getProduct } from "@/modules/catalog/server/queries";
import {
  colorsOf,
  getCategoryModels,
  getOffer,
} from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { DraftColor, ProductDraft } from "../schemas";
import {
  type FindSimilarTitlesInput,
  rankSimilarTitles,
  type SimilarTitle,
  type SimilarTitles,
} from "../similarTitles";
import { readDraft } from "./store";

export const firstTitle = (colors: DraftColor[]): string | null =>
  colors.map(({ title }) => title.trim()).find(Boolean) ?? null;

/** The title of the offer of the first color of a published model, or of the next one when that offer is gone. */
async function offerTitle(
  actor: Actor,
  productId: string,
): Promise<SimilarTitle | null> {
  const product = await getProduct(actor, productId);
  if (!product) return null;
  const offersIds = product.offersIds ?? {};
  const colors = colorsOf(product.colorVariants);
  // The map has no order of its own, the colors of the product have. An old product has a list instead of a map.
  const ids = [
    ...colors.flatMap(
      (variant) => offersIds[getColorVariantName(variant)] ?? [],
    ),
    ...Object.values(offersIds),
  ];
  for (const id of ids) {
    const title =
      typeof id === "string" && (await getOffer(actor, id))?.title?.trim();
    if (title) return { title, brand: product.brand ?? "", colors };
  }
  return null;
}

/** The title of the model the colors of the draft join (an offer) or wait for (a draft), or null. */
export async function joinedModelTitle(
  actor: Actor,
  { addsColorTo, waitsForDraft }: ProductDraft,
): Promise<SimilarTitle | null> {
  if (addsColorTo) return offerTitle(actor, addsColorTo);
  if (!waitsForDraft) return null;
  const model = await readDraft(waitsForDraft);
  const title = firstTitle(model?.colors ?? []);
  return model && title
    ? { title, brand: model.brand, colors: colorsOf(model.colors) }
    : null;
}

/**
 * Titles to copy for the stage Tytuł (F3 spec §3a): of the model the colors join, and of the most similar offered models
 * of the category. Reads only, so it needs no lock. Reads the saved draft, so the card saves first.
 */
export async function findSimilarTitles(
  actor: Actor,
  { draftId }: FindSimilarTitlesInput,
): Promise<SimilarTitles> {
  authorize(actor, "panel.access");
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  if (!draft.categoryId) return { categoryChosen: false };
  const [models, modelTitle] = await Promise.all([
    getCategoryModels(actor, draft.categoryId),
    joinedModelTitle(actor, draft),
  ]);
  return {
    categoryChosen: true,
    modelTitle,
    // The joined model is shown first, so the five places go to other titles.
    similar: rankSimilarTitles(
      draft,
      models.filter(
        ({ productId, title }) =>
          productId !== draft.addsColorTo && title !== modelTitle?.title,
      ),
    ),
  };
}
