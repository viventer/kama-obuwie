import { z } from "zod";
import { allegroParametersToSkip } from "@/modules/catalog/constants";
import type { ProductParameters } from "@/modules/catalog/schemas";
import { type ColorFields, findOtherColorName } from "./colors";
import { hasOnlyFakeLeather, titleSaysLeather } from "./leather";
import { hasValue } from "./parameters";
import { DraftIdSchema, type ProductDraft } from "./schemas";
import {
  brandPattern,
  coveredText,
  FEATURES,
  factsOf,
  plain,
} from "./titlesProposal";

/**
 * Titles of similar offered models to copy (F3 spec §3a). Chosen by the parameters, without AI: a person copies a title
 * and changes the words that do not fit, so the card marks the words the data of the model does not confirm.
 */

export const FindSimilarTitlesSchema = z.object({ draftId: DraftIdSchema });
export type FindSimilarTitlesInput = z.output<typeof FindSimilarTitlesSchema>;

/** A title and what its words are checked against: the brand and the colors of the model it comes from. */
export type SimilarTitle = {
  title: string;
  brand: string;
  colors: ColorFields[];
};

export type SimilarTitles =
  | { categoryChosen: false }
  | {
      categoryChosen: true;
      /** Of the model the colors join or wait for. Its features are the features of this model. */
      modelTitle: SimilarTitle | null;
      similar: SimilarTitle[];
    };

/** What ranking compares of an offered model. */
export type RankedModel = SimilarTitle & {
  parameters: ProductParameters;
  features: string[];
};

/** Say nothing about the kind of shoe, or are compared on their own (the gender). */
const NOT_COMPARED = [
  ...allegroParametersToSkip,
  "Marka",
  "Model",
  "Nazwa koloru producenta",
  "Kolor podeszwy",
  "Rozmiar US",
  "Rozmiar UK",
  "Informacje o bezpieczeństwie",
  "Waga produktu z opakowaniem jednostkowym",
  "Stan",
];
const GENDER = "Płeć";

export const SIMILAR_SHOWN = 5;

/** Filled parameters as comparable text: the order of a multiple choice and the case say nothing. */
function valuesOf(parameters: ProductParameters): Map<string, string> {
  const values = new Map<string, string>();
  for (const [name, value] of [
    ...Object.entries(parameters.required ?? {}),
    ...Object.entries(parameters.optional ?? {}),
  ]) {
    if (!hasValue(value)) continue;
    values.set(
      name,
      [value]
        .flat()
        .map((item) => String(item).trim().toLowerCase())
        .sort()
        .join("|"),
    );
  }
  return values;
}

const brandKey = (brand: string) => brand.trim().toLocaleLowerCase("pl");

/**
 * The share of parameters with the same value, half the share of the same features and a little for the same brand.
 * Measured on the titles of production (F3 tech-notes.md): with 5 titles a person needs to change at most 2 words of
 * one of them for 3 of 4 models.
 */
function similarity(
  own: { values: Map<string, string>; features: Set<string>; brand: string },
  other: { values: Map<string, string>; features: Set<string>; brand: string },
): number {
  const names = new Set(
    [...own.values.keys(), ...other.values.keys()].filter(
      (name) => !NOT_COMPARED.includes(name) && name !== GENDER,
    ),
  );
  const sameValues = [...names].filter(
    (name) => own.values.get(name) === other.values.get(name),
  ).length;
  const allFeatures = new Set([...own.features, ...other.features]);
  const sameFeatures = [...own.features].filter((feature) =>
    other.features.has(feature),
  ).length;
  return (
    sameValues / Math.max(1, names.size) +
    (0.5 * sameFeatures) / Math.max(1, allFeatures.size) +
    (own.brand !== "" && own.brand === other.brand ? 0.3 : 0)
  );
}

/**
 * The titles of the models most like the draft, without repeating a title. A model for another gender comes only when
 * there is none for the same one. `models` come the newest first, and that order decides a tie.
 */
export function rankSimilarTitles(
  draft: Pick<ProductDraft, "parameters" | "features" | "brand">,
  models: RankedModel[],
  limit = SIMILAR_SHOWN,
): SimilarTitle[] {
  const describe = (
    model: Pick<RankedModel, "parameters" | "features" | "brand">,
  ) => ({
    values: valuesOf(model.parameters),
    features: new Set(model.features.map((feature) => feature.toLowerCase())),
    brand: brandKey(model.brand),
  });
  const own = describe(draft);
  const gender = own.values.get(GENDER);
  const scored = models.map((model, index) => {
    const other = describe(model);
    return {
      model,
      index,
      score: similarity(own, other),
      sameGender:
        !gender ||
        !other.values.has(GENDER) ||
        other.values.get(GENDER) === gender,
    };
  });
  const ofGender = scored.filter(({ sameGender }) => sameGender);
  const seen = new Set<string>();
  return (ofGender.length > 0 ? ofGender : scored)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .flatMap(({ model: { title, brand, colors } }) => {
      const key = title.trim().replace(/\s+/g, " ").toLowerCase();
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ title, brand, colors }];
    })
    .slice(0, limit);
}

/** A word of a title or the spaces between words, where it starts and the reason to check it, or null. */
export type TitleWord = { text: string; start: number; doubt: string | null };

/**
 * Splits a copied title into words and marks the ones the draft does not confirm: a color or a brand of the model it
 * comes from, and a feature from spec §5 without cover in the data of the draft. `ofSameModel`: the title of the model
 * the colors join, whose features are the features of this one.
 */
export function markTitleWords(
  { title, brand, colors }: SimilarTitle,
  draft: Pick<ProductDraft, "parameters" | "features" | "brand" | "colors">,
  { ofSameModel = false }: { ofSameModel?: boolean } = {},
): TitleWord[] {
  const facts = factsOf(draft);
  const covered = coveredText(facts, null);
  const uncovered = ofSameModel
    ? []
    : FEATURES.filter(({ said }) => !said.test(covered));
  const isFakeLeather =
    hasOnlyFakeLeather(facts.map(({ value }) => value)) &&
    titleSaysLeather(title);
  const otherBrand =
    !ofSameModel &&
    brand.trim() !== "" &&
    brandKey(brand) !== brandKey(draft.brand) &&
    brand.trim();
  const brandWords = otherBrand ? brandPattern(otherBrand, "giu") : null;
  const brandMatches = new Set<number>();
  if (brandWords)
    for (const match of title.matchAll(brandWords)) {
      for (let at = match.index; at < match.index + match[0].length; at += 1)
        brandMatches.add(at);
    }
  const ownColors = draft.colors.filter(({ color }) => color);

  const words: TitleWord[] = [];
  let at = 0;
  for (const text of title.split(/(\s+)/)) {
    const start = at;
    at += text.length;
    if (!text.trim()) {
      words.push({ text, start, doubt: null });
      continue;
    }
    const word = plain(text);
    let doubt: string | null = null;
    if (
      Array.from(text, (_, offset) => start + offset).some((position) =>
        brandMatches.has(position),
      )
    )
      doubt = "Marka innego modelu.";
    else if (
      ownColors.length > 0 &&
      ownColors.every((own) => findOtherColorName(text, own, colors) !== null)
    )
      doubt = "Kolor innego modelu.";
    else if (isFakeLeather && /sk[óo]r/i.test(text))
      doubt = "Skóra tego modelu jest ekologiczna.";
    // "Nieocieplane" says the shoe has no such feature.
    else if (uncovered.some(({ said }) => said.test(word)))
      doubt = "Tego nie ma w parametrach ani cechach modelu.";
    words.push({ text, start, doubt });
  }
  return words;
}
