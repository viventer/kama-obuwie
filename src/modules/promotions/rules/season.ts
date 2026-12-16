import type { PromotionColour } from "../schemas";
import { addDays, monthOf } from "./dates";
import { popularityRowFor } from "./popularity";

const WINDOW_DAYS = 10;

/**
 * The popularity of the category in the next 10 days against its yearly average: 1 is an average month. Null when the
 * category is not in the sheet (the score then counts it as 1).
 */
export const seasonIndex = (
  category: PromotionColour["category"],
  date: string,
): number | null => {
  const row = category ? popularityRowFor(category) : null;
  if (!row) return null;
  const average = row.months.reduce((a, b) => a + b, 0) / 12;
  let sum = 0;
  for (let i = 0; i < WINDOW_DAYS; i++) {
    sum += row.months[monthOf(addDays(date, i))];
  }
  return sum / WINDOW_DAYS / average;
};
