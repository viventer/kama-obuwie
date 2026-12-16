/** "TR-90" and "tr 90" are the same code (spec §3). */
const normalize = (value: string): string =>
  value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s\p{Dash}]/gu, "");

/** A brand or a code has at least one character that the key keeps: only hyphens and spaces name no model. */
export const isModelName = (value: string): boolean => normalize(value) !== "";

/** Two models with the same key are the same model. Null until the brand and the code are filled in. */
export function modelKey(
  brand: string,
  manufacturerCode: string,
): string | null {
  const parts = [normalize(brand), normalize(manufacturerCode)];
  // The separator keeps "AB" + "C1" apart from "A" + "BC1".
  return parts.every(Boolean) ? parts.join("|") : null;
}
