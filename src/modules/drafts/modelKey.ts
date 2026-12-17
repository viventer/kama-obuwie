import type { ColorFields } from "./colors";

/** "TR-90" and "tr 90" are the same code (spec §3). */
const normalize = (value: string): string =>
  value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\p{Dash}]/gu, "");

/** A brand or a code has at least one character that the key keeps: only hyphens and spaces name no model. */
export const isModelName = (value: string): boolean => normalize(value) !== "";

/** The text the old "Bez marki" switch saved as a brand. Only for reading old imports and products: it is no brand. */
export const isNoBrand = (brand: string): boolean =>
  brand.trim().toLowerCase() === "bez marki";

/** Two models with the same key are the same model. Null until the code is filled in; the brand may be empty. */
export function modelKey(
  brand: string,
  manufacturerCode: string,
): string | null {
  const code = normalize(manufacturerCode);
  // The separator keeps "AB" + "C1" apart from "A" + "BC1".
  return code ? `${normalize(brand)}|${code}` : null;
}

/** The name of a model on the list and in the card: brand and code, or a placeholder until the code is typed. */
export const draftName = (draft: {
  id: string;
  brand: string;
  manufacturerCode: string;
}): string =>
  isModelName(draft.manufacturerCode)
    ? [draft.brand.trim(), draft.manufacturerCode.trim()]
        .filter(Boolean)
        .join(" ")
    : `Model #${draft.id.slice(0, 6)}`;

/** A model with the same brand and code (spec §3). `kind` decides what the card proposes. */
export type ExistingModel = {
  /** draft: join it. product: a draft with only the new color. legacy: a warning and a new model. */
  kind: "draft" | "product" | "legacy";
  id: string;
  /**
   * The model it belongs to, so one model and the drafts with its further colors have the same one: the id of a product,
   * `addsColorTo` or `waitsForDraft` of a draft with a color, else the id of the draft. When the draft that is waited for
   * has an offer already, the id of its product.
   */
  modelId: string;
  brand: string;
  manufacturerCode: string;
  colors: ColorFields[];
  /** To tell duplicates apart. Null when the model has no photo. */
  imageUrl: string | null;
};

/**
 * Models the draft could join: not the draft itself and not its own model (colors put aside from it have `modelId` =
 * its id). Legacy ones are left out: they are only a warning, and the caller filters `kind === "legacy"` itself.
 */
export const otherModelsOf = (
  draft: { id: string },
  existing: ExistingModel[],
): ExistingModel[] =>
  existing.filter(
    (model) =>
      model.kind !== "legacy" &&
      model.id !== draft.id &&
      model.modelId !== draft.id,
  );
