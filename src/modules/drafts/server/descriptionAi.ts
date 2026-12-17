import "server-only";

import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { getCategory } from "@/modules/catalog/server/queries";
import { findSimilarProducts } from "@/modules/offers/server/queries";
import {
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import type { RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { sectionText } from "../description";
import {
  type AcceptDescriptionsInput,
  canRewrite,
  type DescriptionAutoInput,
  type DescriptionAutoResult,
  DescriptionVersionSchema,
  descriptionSubjectKey,
  featureFacts,
  type GenerateDescriptionInput,
  needsRequest,
  parameterFacts,
  plainTextOf,
  rewriteTextOf,
  type SpecificationInput,
  sameText,
  sectionHtml,
  type TextInput,
  textContentOf,
} from "../descriptionProposal";
import type { DraftSection, ProductDraftWithId } from "../schemas";
import { inheritsModel } from "../stages";
import { selectTitlePhotos } from "../titlesProposal";
import {
  advantagesTask,
  ownTask,
  rewriteTask,
  salesTask,
  specificationTask,
} from "./descriptionTasks";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { getCategoryParameters } from "./queries";
import { readDraft, readPhotos } from "./store";

const TEXT_TASKS = {
  sales: salesTask,
  advantages: advantagesTask,
  own: ownTask,
  rewrite: rewriteTask,
};

const SIMILAR_TEXT_LENGTH = 1500;

/** Takes or extends the lock, so it goes before the read. */
async function readLocked(
  actor: Actor,
  draftId: string,
): Promise<ProductDraftWithId> {
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  return draft;
}

/** Variables like `{kolor}` are not text about a shoe. */
const withoutVariables = (text: string): string =>
  text.replace(/\{[^{}]*\}/g, "").trim();

/** The written texts of the other sections, so the new one does not repeat them. */
const otherTextsOf = (sections: DraftSection[], sectionId: string): string[] =>
  sections
    .filter(
      (section) =>
        section.id !== sectionId &&
        section.promptId !== "specification" &&
        sectionText(section) === "written",
    )
    .map((section) =>
      withoutVariables(plainTextOf(textContentOf(section) ?? "")),
    )
    .filter(Boolean);

/**
 * Asks for one text of the description. The input is built here from the saved draft, so the card saves first. With
 * `fix` the command and the request come from the saved version and not from the browser. Refuses without the lock, a
 * category or a place for the text, for an inherited description and once the model is published or being published.
 */
export async function generateDescription(
  actor: Actor,
  { draftId, sectionId, fix, ...asked }: GenerateDescriptionInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const draft = await readLocked(actor, draftId);
  await requireNotPublished(draft, "INVALID");
  if (inheritsModel(draft))
    throw new AppError(
      "INVALID",
      "Opis jest przejęty z modelu i nie można go tu zmienić.",
    );
  const section = draft.description.find(({ id }) => id === sectionId);
  if (!section)
    throw new AppError("INVALID", "Tej sekcji nie ma już w opisie.");
  const content = textContentOf(section);
  if (content === null)
    throw new AppError("INVALID", "Ta sekcja nie ma miejsca na tekst.");
  const { categoryId } = draft;
  const category = categoryId ? await getCategory(actor, categoryId) : null;
  if (!categoryId || !category)
    throw new AppError(
      "INVALID",
      "Wybierz najpierw kategorię w etapie Parametry.",
    );

  const subjectKey = descriptionSubjectKey(draft.id, section.id);
  const saved = fix
    ? DescriptionVersionSchema.parse(
        (await getProposalVersion(actor, subjectKey, fix.basedOn)).output,
      )
    : null;
  const command = saved?.command ?? asked.command;
  const categoryName = getCategoryDisplayName(category);

  if (command === "specification") {
    if (parameterFacts(draft, null).length === 0)
      throw new AppError(
        "INVALID",
        "Wypełnij najpierw parametry, z których ma powstać specyfikacja.",
      );
    // Only Allegro knows the units, and "Wysokość obcasa: 5" must not reach an offer.
    const { parameters } = await getCategoryParameters(actor, { categoryId });
    if (!parameters)
      throw new AppError(
        "EXTERNAL",
        "Nie udało się pobrać parametrów z Allegro. Spróbuj ponownie.",
      );
    const input: SpecificationInput = {
      category: categoryName,
      parameters: parameterFacts(draft, parameters),
    };
    return requestProposal(actor, specificationTask, subjectKey, input, fix);
  }

  if (command === "rewrite" && !fix && !canRewrite(section))
    throw new AppError(
      "INVALID",
      "Poprawić można tylko wpisany tekst bez zmiennych w klamrach.",
    );
  // A request left in the card next to a ready instruction is not sent.
  const request =
    saved && saved.command !== "specification" ? saved.request : asked.request;

  const color = draft.colors.at(0);
  const [{ parameters }, similar, photos] = await Promise.all([
    getCategoryParameters(actor, { categoryId }),
    findSimilarProducts(actor, { categoryId, brand: draft.brand }),
    readPhotos(color?.photoIds ?? []),
  ]);
  const input: TextInput = {
    request: needsRequest(command) ? request : "",
    category: categoryName,
    brand: draft.brand,
    facts: [...parameterFacts(draft, parameters), ...featureFacts(draft)],
    // In a correction the section may have lost its text, or got variables, since the version was made.
    currentText:
      command === "rewrite" && canRewrite(section)
        ? rewriteTextOf(content)
        : null,
    otherTexts: otherTextsOf(draft.description, section.id),
    similarTexts: similar
      .map(({ description }) =>
        withoutVariables(description.join("\n")).slice(0, SIMILAR_TEXT_LENGTH),
      )
      .filter(Boolean),
    images:
      command === "rewrite" || !color ? [] : selectTitlePhotos(color, photos),
  };
  return requestProposal(actor, TEXT_TASKS[command], subjectKey, input, fix);
}

/**
 * Marks versions as accepted, after the card saved their texts. Writes no text. `edited`: the saved text differs from
 * the one of the version. Can be repeated. A section that is gone is skipped.
 */
export async function acceptDescriptions(
  actor: Actor,
  { draftId, sections }: AcceptDescriptionsInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const draft = await readLocked(actor, draftId);
  for (const { sectionId, n } of sections) {
    const section = draft.description.find(({ id }) => id === sectionId);
    const content = section ? textContentOf(section) : null;
    if (content === null) continue;
    const subjectKey = descriptionSubjectKey(draftId, sectionId);
    const { output } = await getProposalVersion(actor, subjectKey, n);
    const version = DescriptionVersionSchema.parse(output);
    await markProposalAccepted(actor, subjectKey, n, {
      edited: !sameText(content, sectionHtml(version, draft)),
    });
  }
}

/**
 * The automat of Opis (spec §3, K19–K21). "start": the questions (`F4.questions`) and the specification; "texts": the
 * advantages and the sales text. Starts nothing, and refuses nothing, when `canRunAuto` says no or every section of the
 * phase was asked for before (`autoSections` with `askedProposals`). Without the lock it refuses like a generation.
 */
export async function runDescriptionAuto(
  actor: Actor,
  { draftId, phase }: DescriptionAutoInput,
): Promise<DescriptionAutoResult> {
  authorize(actor, "panel.access");
  void draftId;
  void phase;
  throw new AppError("INVALID", "Not implemented yet.");
}
