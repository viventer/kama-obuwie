import { z } from "zod";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
import { hasValue } from "./parameters";
import type { DraftPhoto, ProductDraft } from "./schemas";

/**
 * The rules of F2 (docs/new-version/features/F2-parametry-ai/spec.md §5 and §7): what AI gets and how its answer is
 * read. Pure. The stage Parametry and the server use the same functions and have no rules of their own.
 */

/** The only features AI may propose. The others cannot be seen in a photo. */
export const AI_FEATURES = [
  "na co dzień",
  "eleganckie",
  "ocieplane",
  "ciepłe",
  "miękkie wnętrze",
] as const;

export const NO_PHOTOS = "Dodaj najpierw zdjęcia modelu.";
export const NOTHING_TO_FILL =
  "AI nie ma już czego uzupełnić. Wyczyść pole, które ma zaproponować od nowa.";

export type AiField = {
  /** Of the Allegro parameter. */
  id: string;
  name: string;
  multiple: boolean;
  /** A material or an insole: always a question, whatever the model answers. */
  askOnly: boolean;
  values: string[];
};

/** The input of the task, built only on the server. */
export type ParametersInput = {
  brand: string;
  manufacturerCode: string;
  colors: string[];
  /** Its name. */
  category: string;
  fields: AiField[];
  /** The parameters that are filled in already. */
  known: { name: string; value: string }[];
  /** The draft has no features yet. */
  withFeatures: boolean;
  /** Storage paths of thumbnails. */
  images: string[];
};

/** The answer of the model, see `parametersOutput`. */
export type ParametersOutput = {
  parameters: Record<
    string,
    { status: "VALUE" | "ASK" | "SKIP"; values: string[]; question: string }
  >;
  features?: (typeof AI_FEATURES)[number][];
};

type DraftValues = Pick<ProductDraft, "brand" | "parameters" | "features">;

export type ParameterProposal = {
  name: string;
  /** In the shape the draft keeps: an array for a parameter with many values. */
  value: string | string[];
};

export type ParameterQuestion = {
  name: string;
  required: boolean;
  /** Null: the screen shows only the name of the field. */
  text: string | null;
  /** At most 4 probable values, all from the Allegro list. */
  candidates: string[];
};

/** What still waits for a person in one version. Required parameters first, each group in the order of Allegro. */
export type ParametersProposal = {
  proposals: ParameterProposal[];
  /** One more proposal, when not empty. */
  features: string[];
  questions: ParameterQuestion[];
};

/** The document of F0 with the proposals for one category of the draft. */
export const parametersSubjectKey = (
  draftId: string,
  categoryId: string,
): string => `draft_${draftId}_params_${categoryId}`;

/** The brand is matched by the code, not by AI: its list is long and the draft knows it. */
const BRAND = "Marka";
/** The value of the Allegro list proposed for a model without a brand. */
const NO_BRAND = "bez marki";
/** Decided by the owner: they cannot be seen in a photo. A person fills them in as ordinary fields. */
const NOT_FOR_AI = [BRAND, "Rozmiar US", "Rozmiar UK", "Tęgość"];
const MAX_LIST_VALUES = 100;
/**
 * OpenAI takes at most 1000 enum values in a schema, and the 3 values of `status` and the features count too, so a
 * field costs its values and 3 more.
 */
const MAX_SCHEMA_VALUES = 900;
const STATUS_VALUES = 3;
const PHOTOS_OF_FIRST_COLOR = 4;
const PHOTOS_OF_NEXT_COLOR = 2;
const MAX_CANDIDATES = 4;
const MAX_QUESTION_LENGTH = 200;

const isAskOnly = (name: string): boolean => /materiał|wkładk/i.test(name);

const fieldKey = (parameterId: string): string => `p_${parameterId}`;

const valuesOfDraft = ({ parameters }: Pick<DraftValues, "parameters">) => ({
  ...parameters.optional,
  ...parameters.required,
});

const requiredFirst = <T extends { required: boolean }>(list: T[]): T[] => [
  ...list.filter(({ required }) => required),
  ...list.filter(({ required }) => !required),
];

const listOf = (parameter: AllegroProductParameter): string[] => [
  ...new Set((parameter.dictionary ?? []).map(({ value }) => value)),
];

const isMultiple = (parameter: AllegroProductParameter): boolean =>
  Boolean(parameter.restrictions?.multipleChoices);

/** Empty fields with a list of values, without `NOT_FOR_AI`, within the limits of spec §7. */
export function selectAiFields(
  parameters: AllegroProductParameter[],
  draft: DraftValues,
): AiField[] {
  const filled = valuesOfDraft(draft);
  const fields: AiField[] = [];
  let used = 0;
  for (const parameter of requiredFirst(parameters)) {
    const { id, name, type } = parameter;
    if (
      type !== "dictionary" ||
      NOT_FOR_AI.includes(name) ||
      hasValue(filled[name])
    )
      continue;
    const values = listOf(parameter);
    const cost = values.length + STATUS_VALUES;
    if (values.length === 0 || values.length > MAX_LIST_VALUES) continue;
    if (used + cost > MAX_SCHEMA_VALUES) continue;
    used += cost;
    fields.push({
      id,
      name,
      multiple: isMultiple(parameter),
      askOnly: isAskOnly(name),
      values,
    });
  }
  return fields;
}

/** Thumbnails: 4 photos of the first color and 2 of every next one, without AI photos and files not uploaded yet. */
export function selectAiPhotos(
  draft: Pick<ProductDraft, "colors">,
  photos: Record<string, Pick<DraftPhoto, "thumbPath" | "state" | "ai">>,
): string[] {
  return draft.colors.flatMap(({ photoIds }, index) =>
    photoIds
      .flatMap((id) => {
        const photo = photos[id];
        return photo && !photo.ai && photo.state !== "uploading"
          ? [photo.thumbPath]
          : [];
      })
      .slice(0, index === 0 ? PHOTOS_OF_FIRST_COLOR : PHOTOS_OF_NEXT_COLOR),
  );
}

/**
 * The answer of the model: `{ parameters: { p_<id>: { status, values, question } }, features? }`. Every field is
 * required and nothing is null. `features` is there only with `withFeatures`.
 */
export function parametersOutput({
  fields,
  withFeatures,
}: Pick<ParametersInput, "fields" | "withFeatures">): z.ZodType<
  ParametersOutput,
  ParametersOutput
> {
  const parameters = z.object(
    Object.fromEntries(
      fields.map(({ id, values }) => [
        fieldKey(id),
        z.object({
          status: z.enum(["VALUE", "ASK", "SKIP"]),
          values: z.array(z.enum(values)),
          question: z.string(),
        }),
      ]),
    ),
  );
  return withFeatures
    ? z.object({ parameters, features: z.array(z.enum(AI_FEATURES)) })
    : z.object({ parameters });
}

// ---------- Reading a saved version ----------

const SavedFieldSchema = z.object({
  status: z.enum(["VALUE", "ASK", "SKIP"]).catch("SKIP"),
  values: z.array(z.string()).catch([]),
  question: z.string().catch(""),
});

const SavedOutputSchema = z
  .object({
    parameters: z.record(z.string(), z.unknown()).catch({}),
    features: z.array(z.string()).catch([]),
  })
  .catch({ parameters: {}, features: [] });

type Reading = {
  parameter: AllegroProductParameter;
  /** What would be proposed. Empty: a question or nothing. */
  proposed: string[];
  question: Omit<ParameterQuestion, "name" | "required"> | null;
};

/** One empty parameter by the table of spec §5, before the values that depend on another field are checked. */
function readField(
  parameter: AllegroProductParameter,
  brand: string,
  saved: unknown,
): Reading {
  const nothing = { parameter, proposed: [], question: null };
  const byName = parameter.required
    ? { ...nothing, question: { text: null, candidates: [] } }
    : nothing;
  if (parameter.name === BRAND) {
    // An empty brand is a model without one: the field in Dane podstawowe is optional.
    const wanted = brand.trim().toLowerCase() || NO_BRAND;
    const found = listOf(parameter).find(
      (value) => value.trim().toLowerCase() === wanted,
    );
    return found
      ? { ...nothing, proposed: [found] }
      : { ...nothing, question: { text: null, candidates: [] } };
  }
  const field = SavedFieldSchema.safeParse(saved);
  if (parameter.type !== "dictionary" || !field.success) return byName;

  const { status, values, question } = field.data;
  const known = new Set(listOf(parameter));
  const listed = [...new Set(values)].filter((value) => known.has(value));
  const text = question.trim();
  const asked = {
    ...nothing,
    question: {
      text: text && text.length <= MAX_QUESTION_LENGTH ? text : null,
      candidates: listed.slice(0, MAX_CANDIDATES),
    },
  };
  if (status === "ASK") return asked;
  if (status === "SKIP" || listed.length === 0) return byName;
  if (
    isAskOnly(parameter.name) ||
    (listed.length > 1 && !isMultiple(parameter))
  )
    return asked;
  return { ...nothing, proposed: listed };
}

/**
 * The table "Jak czytać wersję" (spec §5), with the brand and with the required fields AI did not get. `output` is the
 * saved version: it may be older than the list of Allegro, so it is not trusted. An unreadable one counts as empty.
 * `parameters` come without `allegroParametersToSkip`, as `CategoryParameters` has them.
 */
export function readParametersProposal({
  output,
  parameters,
  draft,
}: {
  output: unknown;
  parameters: AllegroProductParameter[];
  draft: DraftValues;
}): ParametersProposal {
  const saved = SavedOutputSchema.parse(output);
  const filled = valuesOfDraft(draft);
  const readings = requiredFirst(parameters)
    .filter(({ name }) => !hasValue(filled[name]))
    .map((parameter) =>
      readField(
        parameter,
        draft.brand,
        saved.parameters[fieldKey(parameter.id)],
      ),
    );

  // A value with `dependsOnValueIds` stays only next to one of those values, filled in or proposed.
  const idsOf = (parameter: AllegroProductParameter, values: string[]) =>
    (parameter.dictionary ?? [])
      .filter(({ value }) => values.includes(value))
      .map(({ id }) => id);
  const filledIds = parameters.flatMap((parameter) => {
    const value = filled[parameter.name];
    return hasValue(value) ? idsOf(parameter, [value].flat().map(String)) : [];
  });
  const fitting = (
    parameter: AllegroProductParameter,
    values: string[],
    ids: Set<string>,
  ) =>
    values.filter((value) => {
      const needed =
        parameter.dictionary?.find((other) => other.value === value)
          ?.dependsOnValueIds ?? [];
      return needed.length === 0 || needed.some((id) => ids.has(id));
    });
  // A proposal that goes can take another one with it, so this repeats until none goes.
  let proposed = readings.map((reading) => reading.proposed);
  let available: Set<string>;
  let isStable = false;
  do {
    available = new Set([
      ...filledIds,
      ...readings.flatMap(({ parameter }, index) =>
        idsOf(parameter, proposed[index]),
      ),
    ]);
    const next = readings.map(({ parameter }, index) =>
      fitting(parameter, proposed[index], available),
    );
    isStable = next.every(
      (values, index) => values.length === proposed[index].length,
    );
    proposed = next;
  } while (!isStable);

  const result: ParametersProposal = {
    proposals: [],
    features:
      draft.features.length === 0
        ? AI_FEATURES.filter((feature) => saved.features.includes(feature))
        : [],
    questions: [],
  };
  for (const [index, reading] of readings.entries()) {
    const { parameter, question } = reading;
    const { name, required } = parameter;
    const values = proposed[index];
    if (values.length > 0) {
      result.proposals.push({
        name,
        value: isMultiple(parameter) ? values : values[0],
      });
    } else if (question) {
      const candidates = fitting(parameter, question.candidates, available);
      // Nothing left to suggest means "as SKIP": an optional field is then an ordinary one.
      const lostAll = question.candidates.length > 0 && candidates.length === 0;
      if (lostAll && !required) continue;
      result.questions.push({
        name,
        required,
        text: lostAll ? null : question.text,
        candidates,
      });
    } else if (required) {
      // Its proposal depended on a value that is not there.
      result.questions.push({ name, required, text: null, candidates: [] });
    }
  }
  return result;
}

const NO_VALUES: DraftValues = {
  brand: "",
  parameters: { required: {}, optional: {} },
  features: [],
};

/** The version holds nothing a person can use: no value, no feature and no question of the model. */
export function recognizedNothing(version: {
  output: unknown;
  parameters: AllegroProductParameter[];
}): boolean {
  const { proposals, features, questions } = readParametersProposal({
    ...version,
    draft: NO_VALUES,
  });
  return (
    // The brand comes from the code, not from the model.
    proposals.every(({ name }) => name === BRAND) &&
    features.length === 0 &&
    questions.every(
      ({ text, candidates }) => text === null && candidates.length === 0,
    )
  );
}

const isSameSet = (a: unknown, b: unknown): boolean => {
  const textOf = (value: unknown) =>
    JSON.stringify([value].flat().map(String).sort());
  return textOf(a) === textOf(b);
};

/**
 * The end of the work with a version: null while a proposal or a required question waits, and when nothing the version
 * proposed or asked about is filled in (so a version without anything is never accepted by itself). `edited`: a saved
 * value differs from the proposed one. Answers to questions and the brand, which AI does not propose, do not count.
 * The screen asks after a save, the server before `markProposalAccepted`.
 */
export function finishedVersion(version: {
  output: unknown;
  parameters: AllegroProductParameter[];
  draft: DraftValues;
}): { edited: boolean } | null {
  const { output, parameters, draft } = version;
  const waiting = readParametersProposal(version);
  if (
    waiting.proposals.length > 0 ||
    waiting.features.length > 0 ||
    waiting.questions.some(({ required }) => required)
  )
    return null;

  // What the version proposed and asked about: the same reading with its own fields empty.
  const saved = SavedOutputSchema.parse(output);
  const names = new Set(
    parameters
      .filter(
        ({ id, name }) => name !== BRAND && fieldKey(id) in saved.parameters,
      )
      .map(({ name }) => name),
  );
  const without = (values: DraftValues["parameters"]["required"]) =>
    Object.fromEntries(
      Object.entries(values).filter(([name]) => !names.has(name)),
    );
  const before = readParametersProposal({
    output,
    parameters,
    draft: {
      brand: draft.brand,
      parameters: {
        required: without(draft.parameters.required),
        optional: without(draft.parameters.optional),
      },
      features: saved.features.length > 0 ? [] : draft.features,
    },
  });

  const filled = valuesOfDraft(draft);
  const proposals = before.proposals.filter(
    ({ name }) => names.has(name) && hasValue(filled[name]),
  );
  const asked = before.questions.filter(
    ({ name }) => names.has(name) && hasValue(filled[name]),
  );
  const hasFeatures = before.features.length > 0 && draft.features.length > 0;
  if (proposals.length === 0 && asked.length === 0 && !hasFeatures) return null;

  return {
    edited:
      proposals.some(({ name, value }) => !isSameSet(filled[name], value)) ||
      (hasFeatures && !isSameSet(draft.features, before.features)),
  };
}
