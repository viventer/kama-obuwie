import "server-only";

import { getCategory } from "@/modules/catalog/server/queries";
import type { ProposalFix } from "@/server/ai/schemas";
import {
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import { defineAiTask } from "@/server/ai/task";
import type { RequestProposalResult } from "@/server/ai/types";
import { untrusted } from "@/server/ai/untrusted";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { variantName } from "../colors";
import { hasValue } from "../parameters";
import {
  finishedVersion,
  NO_PHOTOS,
  NOTHING_TO_FILL,
  type ParametersInput,
  parametersOutput,
  parametersSubjectKey,
  selectAiFields,
  selectAiPhotos,
} from "../parametersProposal";
import { inheritsModel } from "../stages";
import { requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { getCategoryParameters } from "./queries";
import { readDraft, readPhotos } from "./store";

/**
 * The initial value of the field "Pytania do człowieka" of "Ustawienia › Zasady AI" (F12): the style of the questions
 * and examples. Only an initial value and the state of the prompt tests: in production, after the first save of the
 * area in the panel, the panel decides and a change here changes nothing.
 */
export const PARAMETERS_DEFAULT_RULES = `- Pytania pisz prostym językiem, bez wstępów, zwrotów grzecznościowych i fachowych skrótów.
- Części buta nazywaj tak jak w sklepie: cholewka, wyściółka, wkładka, podeszwa, zapiętek.
- Przykład pytania: „Z czego jest wyściółka? Sprawdź metkę po wewnętrznej stronie buta.”`;

/** Fixed rules. A change needs a decision of the owner and a change of the spec. */
const PARAMETERS_FIXED = `Uzupełniasz parametry oferty buta na podstawie jego zdjęć. Odpowiadasz wyłącznie w podanym formacie.

Reguły stałe:
- Wybierasz tylko wartości z list podanych w formacie odpowiedzi.
- status VALUE: cechę wyraźnie widać na zdjęciach. W values są wybrane wartości, a question jest pusty.
- status ASK: masz wątpliwość albo cechy nie widać na zdjęciach. W values są najwyżej 4 najbardziej prawdopodobne wartości, a w question pytanie po polsku, najwyżej 200 znaków, które mówi, gdzie sprawdzić odpowiedź.
- Pole oznaczone „tylko pytanie” ma zawsze status ASK.
- status SKIP: parametr nie dotyczy tego buta. values i question są puste.
- features: tylko cechy, które wyraźnie widać na zdjęciach, inaczej pusta lista.
- Parametry są wspólne dla wszystkich kolorów modelu, więc nie opisuj różnic między kolorami.
- Reguły stałe mają pierwszeństwo przed zasadami sklepu.`;

function promptOf({
  brand,
  manufacturerCode,
  colors,
  category,
  fields,
  known,
}: ParametersInput): string {
  const lines = fields.map(({ id, name, multiple, askOnly }) => {
    const notes = [multiple ? "można wybrać kilka" : "jedna wartość"];
    if (askOnly) notes.push("tylko pytanie");
    return `- p_${id}: ${name} (${notes.join(", ")})`;
  });
  return [
    "Załączone zdjęcia pokazują jeden model buta, także w różnych kolorach.",
    untrusted(
      "Model",
      [
        ...(brand.trim() ? [`Marka: ${brand}`] : []),
        `Kod producenta: ${manufacturerCode}`,
        `Kolory: ${colors.join(", ")}`,
        `Kategoria: ${category}`,
      ].join("\n"),
    ),
    ...(known.length > 0
      ? [
          untrusted(
            "Wypełnione pola",
            known.map(({ name, value }) => `${name}: ${value}`).join("\n"),
          ),
        ]
      : []),
    ...(lines.length > 0
      ? [
          `Pola do uzupełnienia (klucz w odpowiedzi: nazwa parametru):\n${lines.join("\n")}`,
        ]
      : []),
  ].join("\n\n");
}

export const parametersTask = defineAiTask({
  id: "F2.parameters",
  feature: "F2",
  version: 3,
  model: "parameters",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 6000,
  rules: {
    area: "parameters",
    fields: {
      questions: {
        label: "Pytania do człowieka",
        hint: "Jak AI pisze pytania o parametry, których nie widać na zdjęciach.",
        default: PARAMETERS_DEFAULT_RULES,
      },
    },
  },
  system: (rules) =>
    `${PARAMETERS_FIXED}\n\nZasady sklepu:\n${rules.questions}`,
  build: (input: ParametersInput) => ({
    prompt: promptOf(input),
    images: input.images,
  }),
  output: (input) => parametersOutput(input),
});

const draftIsGone = () =>
  new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");

async function parametersOf(actor: Actor, categoryId: string) {
  const { parameters } = await getCategoryParameters(actor, { categoryId });
  if (!parameters)
    throw new AppError(
      "EXTERNAL",
      "Nie udało się pobrać parametrów z Allegro.",
    );
  return parameters;
}

/**
 * Starts one generation for the stage Parametry. The browser sends only ids and the correction: everything the model
 * gets is read here, after `requireLock`. `categoryId` is the one on the screen and is only compared with the saved one. Refused (INVALID) without a category, for a draft that inherits its
 * parameters, without photos and when no field is empty; and, like a save, when the model is published.
 */
export async function generateParameters(
  actor: Actor,
  {
    draftId,
    categoryId,
    fix,
  }: { draftId: string; categoryId: string; fix?: ProposalFix },
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft) throw draftIsGone();
  await requireNotPublished(draft, "INVALID");
  if (inheritsModel(draft))
    throw new AppError(
      "INVALID",
      "Parametry są przejęte z modelu i nie można ich tu zmienić.",
    );
  if (!draft.categoryId)
    throw new AppError("INVALID", "Wybierz najpierw kategorię.");
  if (draft.categoryId !== categoryId)
    throw new AppError(
      "INVALID",
      "Kategoria modelu się zmieniła. Spróbuj ponownie.",
    );
  const photos = await readPhotos(
    draft.colors.flatMap(({ photoIds }) => photoIds),
  );
  const images = selectAiPhotos(draft, Object.fromEntries(photos));
  if (images.length === 0) throw new AppError("INVALID", NO_PHOTOS);

  const [parameters, category] = await Promise.all([
    parametersOf(actor, categoryId),
    getCategory(actor, categoryId),
  ]);
  const fields = selectAiFields(parameters, draft);
  const withFeatures = draft.features.length === 0;
  if (fields.length === 0 && !withFeatures)
    throw new AppError("INVALID", NOTHING_TO_FILL);

  const filled = {
    ...draft.parameters.optional,
    ...draft.parameters.required,
  };
  return requestProposal(
    actor,
    parametersTask,
    parametersSubjectKey(draftId, categoryId),
    {
      brand: draft.brand,
      manufacturerCode: draft.manufacturerCode,
      colors: draft.colors.map(variantName).filter(Boolean),
      category: category?.name ?? "",
      fields,
      known: parameters.flatMap(({ name }) => {
        const value = filled[name];
        return hasValue(value)
          ? [{ name, value: [value].flat().join(", ") }]
          : [];
      }),
      withFeatures,
      images,
    },
    fix,
  );
}

/**
 * After a save: marks version `n` as accepted when nothing in it waits any more (`finishedVersion`), else does nothing.
 * Writes nothing to the draft. Safe to repeat.
 */
export async function acceptParametersProposal(
  actor: Actor,
  {
    draftId,
    categoryId,
    n,
  }: { draftId: string; categoryId: string; n: number },
): Promise<void> {
  authorize(actor, "panel.access");
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft) throw draftIsGone();
  // The proposals belong to a category the draft has no more.
  if (draft.categoryId !== categoryId) return;

  const parameters = await parametersOf(actor, categoryId);
  const subjectKey = parametersSubjectKey(draftId, categoryId);
  const { output } = await getProposalVersion(actor, subjectKey, n);
  const finished = finishedVersion({ output, parameters, draft });
  if (finished) await markProposalAccepted(actor, subjectKey, n, finished);
}
