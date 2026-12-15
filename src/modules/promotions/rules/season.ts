import { addDays, monthOf } from "./dates";
import { popularityRowFor } from "./popularity";

export type SeasonIndex = {
  /** Popularity over the next 10 days divided by the category's yearly average. 1 = an average month. */
  index: number;
  /** False when the category has no row in the popularity sheet: the index is 1 and the caller shows a warning. */
  assigned: boolean;
};

const WINDOW_DAYS = 10;

export const seasonIndex = (
  category: { rootCategory: string; name: string },
  date: string,
): SeasonIndex => {
  const row = popularityRowFor(category);
  if (!row) return { index: 1, assigned: false };
  const average = row.months.reduce((a, b) => a + b, 0) / 12;
  let sum = 0;
  for (let i = 0; i < WINDOW_DAYS; i++)
    sum += row.months[monthOf(addDays(date, i))];
  return { index: sum / WINDOW_DAYS / average, assigned: true };
};
