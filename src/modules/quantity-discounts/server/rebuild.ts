import "server-only";

import type { AllegroCategorisedOffer } from "@/integrations/allegro/quantity-discounts";
import type { CategoryPlan } from "../plan";
import type { QuantityDiscountCategory } from "../schemas";

/** Carries out `create`, `rebuild` or `remove` of one category (spec §4.1 and §4.2). Throws when the category failed. */
export async function applyPlan(_input: {
  runId: string;
  plan: CategoryPlan;
  offers: AllegroCategorisedOffer[];
  document: QuantityDiscountCategory | undefined;
}): Promise<void> {
  throw new Error("not implemented");
}
