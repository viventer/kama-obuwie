import "server-only";

import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { getCategory, getSizingTable } from "@/modules/catalog/server/queries";
import { getCategoryModels } from "@/modules/offers/server/queries";
import {
  getProposalInstructions,
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import type { RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { ProductDraft } from "../schemas";
import { rankSimilarTitles } from "../similarTitles";
import {
  type AcceptTitleInput,
  asksForBrand,
  asksForColor,
  factsOf,
  type GenerateTitlesInput,
  hasBrand,
  isPopularColor,
  selectTitlePhotos,
  type TitlesInput,
  TitlesVersionSchema,
  titleLengths,
  titleSubjectKey,
} from "../titlesProposal";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { firstTitle, joinedModelTitle } from "./similarTitles";
import { readDraft, readPhotos } from "./store";
import { titlesTask } from "./titlesTask";

/** Takes or extends the lock, so it goes before the read. */
async function readColor(actor: Actor, draftId: string, colorId: string) {
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  const color = draft.colors.find(({ id }) => id === colorId);
  if (!color) throw new AppError("INVALID", "Tego koloru nie ma już w modelu.");
  return { draft, color };
}

/** The title the new one follows: of the model the color joins or waits for, else of another color of this draft. */
async function patternTitleOf(
  actor: Actor,
  draft: ProductDraft,
  colorId: string,
): Promise<string | null> {
  const ofModel = (await joinedModelTitle(actor, draft))?.title ?? null;
  return ofModel ?? firstTitle(draft.colors.filter(({ id }) => id !== colorId));
}

/**
 * Asks for titles of one color. The input is built here from the saved draft, so the card saves first. Refuses without
 * a category, without the lock and once the model is published or being published.
 */
export async function generateTitles(
  actor: Actor,
  { draftId, colorId, fix }: GenerateTitlesInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const { draft, color } = await readColor(actor, draftId, colorId);
  await requireNotPublished(draft, "INVALID");
  const category = draft.categoryId
    ? await getCategory(actor, draft.categoryId)
    : null;
  if (!draft.categoryId || !category)
    throw new AppError(
      "INVALID",
      "Wybierz najpierw kategorię w etapie Parametry.",
    );

  const { sizingTableId } = draft.basics;
  const subjectKey = titleSubjectKey(draft.id, color.id);
  const [models, patternTitle, sizingTable, photos, earlierInstructions] =
    await Promise.all([
      getCategoryModels(actor, draft.categoryId),
      patternTitleOf(actor, draft, color.id),
      sizingTableId ? getSizingTable(actor, sizingTableId) : null,
      readPhotos(color.photoIds),
      fix ? getProposalInstructions(actor, subjectKey, fix.basedOn) : [],
    ]);
  // The same titles the card offers to copy, so the AI follows the most similar models.
  const similarTitles = rankSimilarTitles(
    draft,
    models.filter(({ productId }) => productId !== draft.addsColorTo),
  ).map(({ title }) => title);
  const instructions = fix ? [fix.instruction, ...earlierInstructions] : [];

  const input: TitlesInput = {
    // "kapcie damskie": the name alone does not say for whom, and the parameters may still be empty.
    category: getCategoryDisplayName(category),
    brand: draft.brand,
    mentionBrand:
      similarTitles.some((title) => hasBrand(title, draft.brand)) ||
      asksForBrand(instructions, draft.brand),
    color: color.color,
    mentionColor:
      isPopularColor(color.color) || asksForColor(instructions, color.color),
    facts: factsOf(draft),
    patternTitle,
    similarTitles,
    ...titleLengths(sizingTable, { isFix: Boolean(fix) }),
    instruction: fix?.instruction ?? null,
    earlierInstructions,
    images: selectTitlePhotos(color, photos),
  };
  return requestProposal(actor, titlesTask, subjectKey, input, fix);
}

/**
 * Marks the version `n` as accepted, after the card saved the chosen title. Writes no title. `edited`: the saved title
 * is none of the version. Can be repeated with the same or another version.
 */
export async function acceptTitle(
  actor: Actor,
  { draftId, colorId, n }: AcceptTitleInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const { color } = await readColor(actor, draftId, colorId);
  const subjectKey = titleSubjectKey(draftId, colorId);
  const { output } = await getProposalVersion(actor, subjectKey, n);
  const { titles } = TitlesVersionSchema.parse(output);
  await markProposalAccepted(actor, subjectKey, n, {
    edited: !titles.includes(color.title),
  });
}
