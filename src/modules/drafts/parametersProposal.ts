import type { z } from "zod";
import type { AllegroProductParameter } from "@/modules/catalog/schemas";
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

/** Empty fields with a list of values, without "Marka", within the limits of spec §7. */
export function selectAiFields(
  _parameters: AllegroProductParameter[],
  _draft: DraftValues,
): AiField[] {
  throw new Error("not implemented");
}

/** Thumbnails: 4 photos of the first color and 2 of every next one, without AI photos and files not uploaded yet. */
export function selectAiPhotos(
  _draft: Pick<ProductDraft, "colors">,
  _photos: Record<string, Pick<DraftPhoto, "thumbPath" | "state" | "ai">>,
): string[] {
  throw new Error("not implemented");
}

/**
 * The answer of the model: `{ parameters: { p_<id>: { status, values, question } }, features? }`. Every field is
 * required and nothing is null. `features` is there only with `withFeatures`.
 */
export function parametersOutput(
  _input: Pick<ParametersInput, "fields" | "withFeatures">,
): z.ZodType {
  throw new Error("not implemented");
}

/**
 * The table "Jak czytać wersję" (spec §5), with the brand and with the required fields AI did not get. `output` is the
 * saved version: it may be older than the list of Allegro, so it is not trusted. An unreadable one counts as empty.
 * `parameters` come without `allegroParametersToSkip`, as `CategoryParameters` has them.
 */
export function readParametersProposal(_version: {
  output: unknown;
  parameters: AllegroProductParameter[];
  draft: DraftValues;
}): ParametersProposal {
  throw new Error("not implemented");
}

/**
 * The end of the work with a version: null while a proposal or a required question waits, and when nothing the version
 * proposed or asked about is filled in (so a version without anything is never accepted by itself). `edited`: a saved
 * value differs from the proposed one. Answers to questions and the brand, which AI does not propose, do not count.
 * The screen asks after a save, the server before `markProposalAccepted`.
 */
export function finishedVersion(_version: {
  output: unknown;
  parameters: AllegroProductParameter[];
  draft: DraftValues;
}): { edited: boolean } | null {
  throw new Error("not implemented");
}
