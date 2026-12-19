import type { PromotionColour } from "../schemas";
import { SEASON_PEAK, SEASON_THRESHOLDS } from "./config";
import { addDays, monthOf } from "./dates";
import { popularityRowFor } from "./popularity";

const WINDOW_DAYS = 10;

/**
 * The popularity of the category in the next 10 days against its yearly average: 1 is an average month. Null when the
 * category is not in the sheet (the score then counts it as 1).
 */
export const seasonFor = (
  category: PromotionColour["category"],
  date: string,
): { index: number; share: number } | null => {
  const row = category ? popularityRowFor(category) : null;
  if (!row) return null;
  const year = row.months.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < WINDOW_DAYS; i++) {
    sum += row.months[monthOf(addDays(date, i))];
  }
  // Divide once so an exact threshold is not rounded down by an intermediate average.
  const index = (sum * 12) / (WINDOW_DAYS * year);
  const peakShare = sum / (WINDOW_DAYS * Math.max(...row.months));
  const share =
    peakShare >= SEASON_PEAK
      ? 1
      : SEASON_THRESHOLDS.filter((threshold) => index >= threshold).length / 4;
  return { index, share };
};
