import { roundToPsychologicalPrice } from "@/modules/offers/prices";
import type { DraftBasics } from "./schemas";

/** The same as "Cena docelowa" of a product. */
const MARKUP = 2.73;

/** Null when there is nothing to suggest: no purchase price, or one too low to give a positive price. */
export function suggestedPriceOf(purchasePrice: number | null): number | null {
  if (purchasePrice === null) return null;
  const price = roundToPsychologicalPrice(purchasePrice * MARKUP);
  return price > 0 ? price : null;
}

/**
 * A new purchase price. The suggested price follows it until someone changes it by hand, which the draft does not
 * record: it follows while it is empty or still the one calculated from the previous purchase price. A cleared purchase
 * price clears a calculated suggested price too.
 */
export function withPurchasePrice(
  basics: DraftBasics,
  purchasePrice: number | null,
): DraftBasics {
  const { suggestedPrice } = basics;
  const isCalculated =
    suggestedPrice === null ||
    suggestedPrice === suggestedPriceOf(basics.purchasePrice);
  return {
    ...basics,
    purchasePrice,
    suggestedPrice: isCalculated
      ? suggestedPriceOf(purchasePrice)
      : suggestedPrice,
  };
}
