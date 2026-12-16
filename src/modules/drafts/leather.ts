/** A value of a parameter that names leather, and one that says it is not real. */
const LEATHER = /skór/i;
const NOT_REAL =
  /\beko|ekologiczn|syntetyczn|sztuczn|skóropodobn|imitacj|wegańsk|\bPU\b/i;
const CALLED_REAL =
  /sk[óo]rzan|sk[óo]r\p{L}*\s+(?:naturaln|prawdziw)|(?:naturaln|prawdziw)\p{L}*\s+sk[óo]r/iu;

/** "Skóra" as a word of its own. */
const LEATHER_WORD = /(?<!\p{L})sk[óo]r(?:a|y|ę|e|ą|ze)?(?!\p{L})/iu;

const saysRealLeather = (text: string): boolean => CALLED_REAL.test(text);

/** For titles: there "skóra" alone means real leather. In a description it may be the skin of a foot. */
export const titleSaysLeather = (title: string): boolean =>
  saysRealLeather(title) || (LEATHER_WORD.test(title) && !NOT_REAL.test(title));

/** `values`: the filled in parameters and features, one value each. */
export function hasOnlyFakeLeather(values: string[]): boolean {
  const leathers = values.filter((value) => LEATHER.test(value));
  return leathers.length > 0 && leathers.every((value) => NOT_REAL.test(value));
}

/**
 * The text calls the shoe leather, although every leather in its data is ecological. For longer AI texts about a
 * shoe (F4).
 */
export const callsFakeLeatherReal = (text: string, values: string[]): boolean =>
  hasOnlyFakeLeather(values) && saysRealLeather(text);
