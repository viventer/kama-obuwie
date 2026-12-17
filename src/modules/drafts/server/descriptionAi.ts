import "server-only";

import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { getCategory } from "@/modules/catalog/server/queries";
import { findSimilarProducts } from "@/modules/offers/server/queries";
import {
  askedProposals,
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
  autoSections,
  canRewrite,
  canRunAuto,
  type DescriptionAutoInput,
  type DescriptionAutoResult,
  DescriptionVersionSchema,
  descriptionQuestionsSubjectKey,
  descriptionSubjectKey,
  featureFacts,
  type GenerateDescriptionInput,
  needsRequest,
  parameterFacts,
  plainTextOf,
  type QuestionsInput,
  rewriteTextOf,
  type SpecificationInput,
  sameText,
  sectionHtml,
  type TextInput,
  textContentOf,
} from "../descriptionProposal";
import { publicationState } from "../publicationState";
import type { DraftSection, ProductDraftWithId } from "../schemas";
import { inheritsModel } from "../stages";
import { selectTitlePhotos } from "../titlesProposal";
import {
  advantagesTask,
  ownTask,
  questionsTask,
  rewriteTask,
  salesTask,
  specificationTask,
} from "./descriptionTasks";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { readPublication } from "./publicationView";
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

async function categoryOf(actor: Actor, { categoryId }: ProductDraftWithId) {
  const category = categoryId ? await getCategory(actor, categoryId) : null;
  if (!categoryId || !category)
    throw new AppError(
      "INVALID",
      "Wybierz najpierw kategorię w etapie Parametry.",
    );
  return { categoryId, name: getCategoryDisplayName(category) };
}

/** The photos of the first color that go to the model. */
async function previewsOf({ colors }: ProductDraftWithId): Promise<string[]> {
  const color = colors.at(0);
  return color
    ? selectTitlePhotos(color, await readPhotos(color.photoIds))
    : [];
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
  { draftId, ...text }: GenerateDescriptionInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const draft = await readLocked(actor, draftId);
  await requireNotPublished(draft, "INVALID");
  return requestSectionText(actor, draft, text);
}

/** `draft`: read under the lock, of a model that is not published or being published. */
async function requestSectionText(
  actor: Actor,
  draft: ProductDraftWithId,
  { sectionId, fix, ...asked }: Omit<GenerateDescriptionInput, "draftId">,
): Promise<RequestProposalResult> {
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
  const { categoryId, name: categoryName } = await categoryOf(actor, draft);

  const subjectKey = descriptionSubjectKey(draft.id, section.id);
  const saved = fix
    ? DescriptionVersionSchema.parse(
        (await getProposalVersion(actor, subjectKey, fix.basedOn)).output,
      )
    : null;
  const command = saved?.command ?? asked.command;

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

  const [{ parameters }, similar, images] = await Promise.all([
    getCategoryParameters(actor, { categoryId }),
    findSimilarProducts(actor, { categoryId, brand: draft.brand }),
    command === "rewrite" ? [] : previewsOf(draft),
  ]);
  const input: TextInput = {
    request: needsRequest(command) ? request : "",
    category: categoryName,
    brand: draft.brand,
    facts: [...parameterFacts(draft, parameters), ...featureFacts(draft)],
    answered: draft.descriptionFacts ?? [],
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
    images,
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

/** The questions before writing (`F4.questions`). */
async function requestQuestions(
  actor: Actor,
  draft: ProductDraftWithId,
  subjectKey: string,
): Promise<RequestProposalResult> {
  const { categoryId, name } = await categoryOf(actor, draft);
  const [{ parameters }, images] = await Promise.all([
    getCategoryParameters(actor, { categoryId }),
    previewsOf(draft),
  ]);
  const input: QuestionsInput = {
    category: name,
    brand: draft.brand,
    facts: [...parameterFacts(draft, parameters), ...featureFacts(draft)],
    answered: draft.descriptionFacts ?? [],
    images,
  };
  return requestProposal(actor, questionsTask, subjectKey, input);
}

/**
 * The automat of Opis (spec §3, K19–K21). "start": the questions and the specification; "texts": the advantages and the
 * sales text. Starts nothing, and refuses nothing, when `canRunAuto` says no, the model is being published or
 * everything of the phase was asked for before. Without the lock it refuses like a generation. A section that cannot be
 * generated now is left out, and a limit stops the rest.
 */
export async function runDescriptionAuto(
  actor: Actor,
  { draftId, phase }: DescriptionAutoInput,
): Promise<DescriptionAutoResult> {
  authorize(actor, "panel.access");
  const draft = await readLocked(actor, draftId);
  const result: DescriptionAutoResult = { started: [], limit: null };
  if (!canRunAuto(draft) || publicationState(await readPublication(draft)))
    return result;

  const questionsKey = descriptionQuestionsSubjectKey(draft.id);
  const keysOf = (sections: Array<{ sectionId: string }>) =>
    sections.map(({ sectionId }) => descriptionSubjectKey(draft.id, sectionId));
  const asked = await askedProposals(actor, [
    questionsKey,
    ...keysOf(autoSections(draft, "start", new Set())),
    ...keysOf(autoSections(draft, "texts", new Set())),
  ]);
  const generations = autoSections(draft, phase, asked).map(
    ({ sectionId, command }) => ({
      subjectKey: descriptionSubjectKey(draft.id, sectionId),
      request: () =>
        requestSectionText(actor, draft, { sectionId, command, request: "" }),
    }),
  );
  // Answers that no text would use are not worth a call, e.g. after an import of the description.
  if (
    phase === "start" &&
    !asked.has(questionsKey) &&
    autoSections(draft, "texts", asked).length > 0
  )
    generations.unshift({
      subjectKey: questionsKey,
      request: () => requestQuestions(actor, draft, questionsKey),
    });

  for (const { subjectKey, request } of generations) {
    try {
      const outcome = await request();
      if (outcome.status === "LIMIT") {
        // A text never gets the limit of images.
        const scope = outcome.scope === "USER" ? "USER" : "COMPANY";
        result.limit = { scope, resetsAt: outcome.resetsAt };
        break;
      }
      result.started.push(subjectKey);
    } catch (error) {
      // No category, no parameters, Allegro or the queue does not answer. The bar of the field stays as it is, and a
      // person can generate by hand.
      const isExpected =
        error instanceof AppError &&
        (error.code === "INVALID" || error.code === "EXTERNAL");
      if (!isExpected) throw error;
    }
  }
  return result;
}
