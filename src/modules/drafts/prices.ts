import { roundToPsychologicalPrice } from "@/modules/offers/prices";

/** The same as "Cena docelowa" of a product. */
const MARKUP = 2.73;

/**
 * The shop and Allegro prices a draft starts with: the purchase price × 2.73, rounded as "Cena docelowa". Null when
 * there is nothing to suggest: no purchase price, or one too low to give a positive price.
 */
export function defaultPriceOf(purchasePrice: number | null): string | null {
  if (purchasePrice === null) return null;
  const price = roundToPsychologicalPrice(purchasePrice * MARKUP);
  return price > 0 ? price.toFixed(2) : null;
}
