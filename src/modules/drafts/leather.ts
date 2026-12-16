/** A value of a parameter that names leather, and one that says it is not real. */
const LEATHER = /skór/i;
const NOT_REAL =
  /\beko|ekologiczn|syntetyczn|sztuczn|skóropodobn|imitacj|wegańsk|\bPU\b/i;
const CALLED_REAL =
  /sk[óo]rzan|sk[óo]r\p{L}*\s+(?:naturaln|prawdziw)|(?:naturaln|prawdziw)\p{L}*\s+sk[óo]r/iu;

export const saysRealLeather = (text: string): boolean =>
  CALLED_REAL.test(text);

/**
 * The text calls the shoe leather, although every leather in its data is ecological. `values`: the filled in
 * parameters and features, one value each. For every AI text about a shoe (F3, F4).
 */
export function callsFakeLeatherReal(text: string, values: string[]): boolean {
  const leathers = values.filter((value) => LEATHER.test(value));
  return (
    leathers.length > 0 &&
    leathers.every((value) => NOT_REAL.test(value)) &&
    saysRealLeather(text)
  );
}
