import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ColorVariant } from "@/modules/catalog/schemas";

/** Values of the Allegro dictionaries, of a draft color, an import group or a product. */
export type ColorFields = Pick<
  ColorVariant,
  "color" | "shade" | "additionalColor"
>;

/** "" until the color is chosen. */
export const variantName = (color: ColorFields): string =>
  color.color ? getColorVariantName(color) : "";

/** The same color, so the photos belong together. */
export const isSameColor = (a: ColorFields, b: ColorFields): boolean =>
  a.color === b.color &&
  (a.shade ?? "") === (b.shade ?? "") &&
  (a.additionalColor ?? "") === (b.additionalColor ?? "");

/**
 * Names used by more than one color. Offers know a color only by its name, so "beżowy, kremowy" and "biały, kremowy"
 * are both "kremowy" and would share photos, SKU and offers. The same color twice is here too; tell it apart with
 * `isSameColor`, because then the answer is "To ten sam kolor" and not another name.
 */
export function repeatedColorNames(colors: ColorFields[]): string[] {
  const names = colors.map(variantName).filter(Boolean);
  return [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
  ];
}

/** Adjectives ("biał-y": biała, białe, białego, biało-) and nouns ("beż": beżu, beżem; "mięt-a": mięty, miętą). */
const ENDINGS =
  "y|i|a|ą|e|ę|o|u|em|ie|iem|ego|iego|ej|iej|emu|iemu|ym|im|ych|ich|ymi|imi";

function inflected(word: string): string {
  // fioletowy: also "w fiolecie", "z fioletem"
  const noun = /^(\p{L}{3,})owy$/u.exec(word)?.[1];
  return noun ? `(?:${formsOf(word)}|${formsOf(noun)})` : formsOf(word);
}

function formsOf(word: string): string {
  // zieleń, zieleni, zielenią; szarość, szarości, szarością
  if (word.endsWith("ń")) return `${word.slice(0, -1)}(?:ń|ni|nią)`;
  if (word.endsWith("ść")) return `${word.slice(0, -2)}(?:ść|ści|ścią)`;
  const stem = word.length > 3 ? word.replace(/[yiaeo]$/, "") : word;
  // fiolet, fiolecie
  const soft = /[td]$/.test(stem)
    ? `|${stem.slice(0, -1)}${stem.endsWith("t") ? "cie" : "dzie"}`
    : "";
  return `(?:${stem}(?:${ENDINGS})?${soft})`;
}

const wordsOf = (value: string): string[] =>
  value.toLowerCase().match(/\p{L}+/gu) ?? [];

const phrasesOf = ({ color, shade, additionalColor }: ColorFields): string[] =>
  [color, shade, additionalColor].flatMap((value) =>
    // Allegro has "brak" as an additional color.
    value && value !== "brak" ? [value] : [],
  );

/**
 * The name of another color of the model found in the text, also inflected ("białe" for "biały"), or null. The longest
 * one when there are more. Names made only of words of the own color are ignored, also inflected ("biało-czarny" has
 * "biały"): the text may hold them. For "Popraw kolor" in titles and for AI texts.
 */
export function findOtherColorName(
  text: string,
  own: ColorFields,
  others: ColorFields[],
): string | null {
  const ownWords = phrasesOf(own).flatMap(wordsOf);
  const isOwn = (word: string) => {
    const pattern = new RegExp(`^${inflected(word)}$`, "u");
    return ownWords.some((ownWord) => pattern.test(ownWord));
  };
  const found = others.flatMap(phrasesOf).filter((phrase) => {
    const words = wordsOf(phrase);
    if (words.every(isOwn)) return false;
    return new RegExp(
      `(?<!\\p{L})${words.map(inflected).join("[^\\p{L}]+")}(?!\\p{L})`,
      "u",
    ).test(text.toLowerCase());
  });
  return found.sort((a, b) => b.length - a.length)[0] ?? null;
}
