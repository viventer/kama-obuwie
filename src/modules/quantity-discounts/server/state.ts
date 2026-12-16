import "server-only";

import {
  fetchCategorisedOffers,
  fetchQuantityDiscounts,
} from "@/integrations/allegro/quantity-discounts";
import { AppError } from "@/server/errors";
import { planCategories } from "../plan";
import { logFailure, reasonOf } from "./failures";
import { readCategories, readSettings } from "./store";

/**
 * Everything the plan needs, read anew, with the plan. Throws an `AppError` with a reason for the user when anything is
 * missing: a plan from a part of the data would remove good discounts.
 */
export async function readState() {
  try {
    // The offers first: a resumed offer is on this list up to 4 s before it is back in its discount.
    const offers = await fetchCategorisedOffers();
    const discounts = await fetchQuantityDiscounts();
    const [settings, categories] = await Promise.all([
      readSettings(),
      readCategories(),
    ]);
    return {
      offers,
      discounts,
      categories,
      plans: planCategories({ settings, categories, discounts, offers }),
    };
  } catch (error) {
    logFailure("readState", error);
    throw new AppError(
      "EXTERNAL",
      `${reasonOf(error, "Nie udało się odczytać ofert i rabatów")}.`,
    );
  }
}
