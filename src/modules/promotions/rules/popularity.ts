// Category popularity by month, copied from docs/new-version/features/F7-wyroznienia/ocena/popularnosc-kategorii.csv
// (spec F7 §2.3). Each row is relative to the peak of its own category (100), so rows are never compared directly:
// the season index divides by the category's own yearly average (see season.ts).
// Months run from January to December.

export const POPULARITY: readonly (readonly [string, readonly number[]])[] = [
  ["Dziecięce komunijne", [3, 11, 54, 100, 58, 7, 0, 0, 0, 0, 0, 0]],
  ["Dziecięce baleriny", [23, 23, 46, 100, 79, 36, 13, 41, 24, 20, 18, 23]],
  ["Dziecięce zimowe", [13, 7, 2, 0, 0, 0, 0, 3, 15, 74, 100, 23]],
  ["Dziecięce kalosze", [9, 9, 25, 20, 42, 30, 80, 40, 100, 54, 11, 6]],
  ["Dziecięce kapcie", [40, 33, 33, 26, 25, 17, 19, 100, 43, 30, 34, 31]],
  ["Dziecięce klapki", [44, 42, 41, 61, 61, 98, 100, 74, 58, 30, 30, 30]],
  ["Dziecięce sandałki", [5, 6, 11, 36, 46, 100, 38, 21, 7, 3, 3, 3]],
  ["Dziecięce sportowe", [12, 22, 100, 64, 44, 30, 27, 71, 52, 25, 17, 9]],
  ["Dziecięce śniegowce", [34, 6, 0, 0, 0, 0, 0, 1, 7, 38, 100, 35]],
  ["Dziecięce trampki", [19, 19, 35, 52, 48, 37, 22, 100, 41, 12, 13, 11]],
  ["Dziecięce wizytowe", [4, 8, 40, 100, 81, 21, 5, 12, 7, 7, 4, 4]],
  ["Dziecięce mokasyny", [6, 9, 35, 100, 90, 32, 11, 19, 11, 8, 5, 5]],
  ["Dziecięce halówki", [20, 22, 49, 25, 14, 8, 11, 96, 100, 62, 68, 23]],
  ["Dziecięce korki", [5, 15, 53, 92, 100, 81, 47, 31, 16, 6, 6, 4]],
  ["Męskie espadryle", [21, 18, 33, 48, 50, 97, 100, 64, 35, 15, 15, 8]],
  ["Męskie kapcie", [54, 33, 30, 27, 25, 26, 25, 23, 33, 46, 63, 100]],
  ["Męskie klapki", [37, 35, 41, 51, 62, 94, 100, 67, 46, 32, 38, 43]],
  ["Męskie mokasyny", [13, 21, 45, 88, 94, 100, 88, 48, 33, 20, 15, 11]],
  ["Męskie półbuty", [43, 45, 80, 99, 100, 72, 59, 56, 65, 54, 46, 42]],
  ["Męskie sandały", [9, 9, 14, 30, 41, 100, 89, 45, 21, 9, 7, 6]],
  ["Męskie sportowe", [45, 50, 100, 95, 81, 76, 65, 63, 63, 66, 71, 50]],
  ["Męskie trampki", [25, 31, 67, 91, 89, 100, 82, 81, 53, 30, 24, 18]],
  ["Męskie trekkingowe", [55, 36, 42, 40, 38, 36, 36, 35, 55, 78, 100, 62]],
  ["Męskie halówki", [32, 28, 31, 20, 19, 12, 14, 100, 78, 40, 42, 30]],
  ["Męskie zimowe", [52, 18, 4, 2, 1, 1, 2, 3, 11, 47, 100, 62]],
  ["Męskie wizytowe", [37, 35, 52, 87, 100, 63, 51, 41, 43, 38, 34, 29]],
  ["Damskie baleriny", [24, 28, 56, 100, 99, 91, 60, 53, 50, 24, 19, 21]],
  ["Damskie botki/kozaki", [40, 31, 23, 9, 6, 4, 5, 11, 41, 100, 96, 57]],
  ["Damskie czółenka", [38, 43, 67, 100, 98, 47, 37, 33, 48, 40, 32, 32]],
  ["Damskie espadryle", [7, 9, 25, 61, 70, 100, 63, 44, 24, 6, 4, 5]],
  ["Damskie japonki", [26, 24, 29, 42, 54, 100, 93, 68, 37, 19, 17, 15]],
  ["Damskie kapcie", [50, 32, 31, 28, 29, 26, 30, 30, 42, 51, 65, 100]],
  [
    "Damskie klapki basenowe",
    [51, 35, 47, 55, 66, 98, 100, 76, 52, 36, 32, 39],
  ],
  ["Damskie klapki casual", [28, 28, 36, 48, 58, 100, 98, 61, 39, 27, 26, 26]],
  ["Damskie mokasyny", [15, 28, 97, 100, 60, 31, 21, 26, 62, 39, 12, 8]],
  ["Damskie półbuty", [21, 37, 100, 81, 58, 34, 26, 31, 64, 50, 20, 13]],
  ["Damskie sandały", [9, 11, 18, 36, 58, 100, 82, 47, 21, 6, 6, 6]],
  ["Damskie sportowe", [27, 41, 100, 74, 63, 46, 41, 47, 51, 39, 28, 18]],
  ["Damskie trampki", [21, 28, 71, 94, 93, 100, 69, 78, 52, 24, 16, 12]],
];

const ROOT_LABELS: Record<string, string> = {
  "obuwie męskie": "Męskie",
  "obuwie damskie": "Damskie",
  "obuwie dziecięce": "Dziecięce",
};

// Our categories that have no row of their own, mapped to the most similar row (spec §2.3, decision of 2026-12-11).
// Key: "<Męskie|Damskie|Dziecięce> <category name>", the name in lower case.
const SIMILAR: Record<string, string> = {
  "Damskie botki": "Damskie botki/kozaki",
  "Damskie kozaki": "Damskie botki/kozaki",
  "Damskie śniegowce": "Damskie botki/kozaki",
  "Damskie zimowe": "Damskie botki/kozaki",
  "Damskie trekkingowe": "Męskie trekkingowe",
  "Damskie halówki": "Męskie halówki",
  "Damskie klapki": "Damskie klapki casual",
  "Damskie sandałki": "Damskie sandały",
  "Damskie sneakersy": "Damskie sportowe",
  "Damskie wizytowe": "Damskie czółenka",
  "Damskie kalosze": "Dziecięce kalosze",
  "Damskie korki": "Dziecięce korki",
  "Męskie botki": "Męskie zimowe",
  "Męskie kozaki": "Męskie zimowe",
  "Męskie śniegowce": "Męskie zimowe",
  "Męskie trapery": "Męskie zimowe",
  "Męskie trzewiki": "Męskie zimowe",
  "Męskie klapki basenowe": "Męskie klapki",
  "Męskie japonki": "Męskie klapki",
  "Męskie sneakersy": "Męskie sportowe",
  "Męskie kalosze": "Dziecięce kalosze",
  "Męskie korki": "Dziecięce korki",
  "Dziecięce botki": "Dziecięce zimowe",
  "Dziecięce kozaki": "Dziecięce zimowe",
  "Dziecięce trapery": "Dziecięce zimowe",
  "Dziecięce trzewiki": "Dziecięce zimowe",
  "Dziecięce półbuty": "Dziecięce wizytowe",
  "Dziecięce czółenka": "Dziecięce wizytowe",
  "Dziecięce sandały": "Dziecięce sandałki",
  "Dziecięce espadryle": "Dziecięce sandałki",
  "Dziecięce japonki": "Dziecięce klapki",
  "Dziecięce klapki basenowe": "Dziecięce klapki",
  "Dziecięce sneakersy": "Dziecięce sportowe",
  "Dziecięce trekkingowe": "Męskie trekkingowe",
};

const normalise = (text: string): string =>
  text.trim().replace(/\s+/g, " ").toLocaleLowerCase("pl");

const ROWS_BY_KEY = new Map(
  POPULARITY.map(([key, months]) => [normalise(key), { key, months }]),
);
const SIMILAR_BY_KEY = new Map(
  Object.entries(SIMILAR).map(([ours, row]) => [normalise(ours), row]),
);

/** Resolves our category to its row of the popularity sheet, or null when it has no assignment. Case does not matter. */
export const popularityRowFor = (category: {
  rootCategory: string;
  name: string;
}): { key: string; months: readonly number[]; exact: boolean } | null => {
  const label = ROOT_LABELS[normalise(category.rootCategory)];
  if (!label) return null;
  const ours = normalise(`${label} ${category.name}`);
  const own = ROWS_BY_KEY.get(ours);
  if (own) return { ...own, exact: true };
  const similar = SIMILAR_BY_KEY.get(ours);
  const row = similar ? ROWS_BY_KEY.get(normalise(similar)) : undefined;
  return row ? { ...row, exact: false } : null;
};

/** Every assignment, for reports and tests: our category ("Męskie półbuty") → sheet row. */
export const categoryAssignments = (): {
  ours: string;
  row: string;
  exact: boolean;
}[] => [
  ...POPULARITY.map(([key]) => ({ ours: key, row: key, exact: true })),
  ...Object.entries(SIMILAR).map(([ours, row]) => ({
    ours,
    row,
    exact: false,
  })),
];
