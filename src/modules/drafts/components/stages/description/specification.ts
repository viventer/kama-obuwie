/** Labels a specification of a shoe is written with, next to the parameter names of the category. */
const LABELS = [
  "rozmiar",
  "długość wkładki",
  "długość wkładki wewnętrznej",
  "kolor",
  "marka",
  "model",
  "kod producenta",
  "materiał",
  "materiał zewnętrzny",
  "materiał wewnętrzny",
  "materiał wkładki",
  "materiał podeszwy",
  "materiał cholewki",
  "cholewka",
  "wyściółka",
  "wkładka",
  "podeszwa",
  "zapięcie",
  "rodzaj zapięcia",
  "nosek",
  "fason",
  "sezon",
  "ocieplenie",
  "wysokość obcasa",
  "wysokość platformy",
  "wysokość obcasa/platformy",
  "wysokość podeszwy",
  "wysokość cholewki",
];

/** Used only in a specification, because they do not inflect. */
const VARIABLES = /\{(rozmiar|kolor|długość wkładki)\}/;
const HEADINGS = ["dane produktu", "specyfikacja", "dane techniczne"];

/** The lines of a text as a customer reads them. */
const linesOf = (html: string): string[] =>
  html
    .replace(/<\/(p|li|h[1-6]|ul|ol)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

function isRow(line: string, labels: Set<string>): boolean {
  // An advantage, "✅ Materiał: …", is sales text.
  if (line.startsWith("✅")) return false;
  if (VARIABLES.test(line)) return true;
  const colon = line.indexOf(":");
  if (colon < 1) return false;
  const label = line.slice(0, colon).replace(/\(.*?\)/g, "");
  return labels.has(label.trim().toLowerCase());
}

const labelsWith = (parameterNames: string[]): Set<string> =>
  new Set([...LABELS, ...parameterNames.map((name) => name.toLowerCase())]);

/** The lines of a text that are a specification of a shoe, "label: value". */
export function specificationRows(
  html: string,
  parameterNames: string[] = [],
): string[] {
  const labels = labelsWith(parameterNames);
  return linesOf(html).filter((line) => isRow(line, labels));
}

/** The text is a specification and nothing else, apart from its heading. */
export function isOnlySpecification(
  html: string,
  parameterNames: string[] = [],
): boolean {
  const labels = labelsWith(parameterNames);
  const lines = linesOf(html).filter(
    (line) => !HEADINGS.includes(line.replace(/:$/, "").toLowerCase()),
  );
  return lines.length > 0 && lines.every((line) => isRow(line, labels));
}
