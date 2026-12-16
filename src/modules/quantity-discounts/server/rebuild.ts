import "server-only";

import { AllegroError } from "@/integrations/allegro/client";
import {
  type AllegroCategorisedOffer,
  type AllegroQuantityDiscount,
  createQuantityDiscount,
  deleteQuantityDiscount,
  fetchCategorisedOffers,
  fetchQuantityDiscounts,
  isRefusal,
  isUnknownOutcome,
  refusedOffers,
} from "@/integrations/allegro/quantity-discounts";
import { orderOffers } from "../order";
import { type CategoryPlan, planCategories } from "../plan";
import type { QuantityDiscountCategory } from "../schemas";
import { LockLostError, logFailure, quoteAllegro } from "./failures";
import {
  deleteCategory,
  readCategories,
  saveDiscounts,
  saveIntent,
} from "./store";

/** After a POST without an answer, before we look for the discount. */
const UNKNOWN_OUTCOME_WAIT_MS = 5_000;
/** The list of active offers shows the end of an offer up to about a second late. */
const ENDED_OFFER_WAIT_MS = 3_000;
/** How many times the active offers are read again after Allegro refused an offer that has ended. */
const MAX_REFETCHES = 2;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Nobody knows whether the discount still exists: no answer to DELETE, and then none to the question about it. */
export class UnknownDeleteError extends AllegroError {}

type Input = {
  plan: CategoryPlan;
  /** Every active offer, also of other categories. */
  offers: AllegroCategorisedOffer[];
  document: QuantityDiscountCategory | undefined;
  /** The managed discounts the category has at Allegro now. Kept up to date here, also when this throws. */
  held: Set<string>;
  /**
   * Extends the lock or throws `LockLostError`. Called before every change, also in Firestore: a run that woke up late
   * must not overwrite what a newer one saved.
   */
  keepLock: () => Promise<void>;
};

/**
 * Carries out `create`, `rebuild` or `remove` of one category (spec §4.1 and §4.2). Throws when the category failed. It
 * may stop after any step: the intent in Firestore tells the next run what could have happened.
 */
export async function applyPlan(
  input: Input,
): Promise<"created" | "rebuilt" | "removed" | "unchanged"> {
  const { plan, held, keepLock } = input;
  const { action, categoryId } = plan;
  if (action.type === "none" || action.type === "error") return "unchanged";
  if (action.type === "remove") {
    await deleteDiscounts(input);
    await keepLock();
    await deleteCategory(categoryId);
    return "removed";
  }

  const acceptedOfferIds = input.document?.acceptedOfferIds ?? [];
  const skippedBefore = input.document?.skipped ?? [];
  const blocked = new Set(plan.blocked.map(({ offerId }) => offerId));
  const candidates = input.offers.filter(
    (offer) => offer.categoryId === categoryId && !blocked.has(offer.id),
  );

  const first = orderOffers(candidates);
  await keepLock();
  await saveIntent(categoryId, [...held], {
    offerIds: first,
    percentage: action.percentage,
  });
  try {
    await deleteDiscounts(input);
  } catch (error) {
    // Nothing was created: without this the intent could claim a discount that a person creates now.
    await keepLock();
    await saveDiscounts(categoryId, {
      promotionIds: [...held],
      takenOver: input.document?.takenOver ?? false,
      acceptedOfferIds,
      skipped: skippedBefore,
    });
    throw error;
  }

  const created = await createAccepted(input, {
    percentage: action.percentage,
    candidates,
    first,
    acceptedOfferIds,
    skippedBefore,
  });
  if (created) return action.type === "create" ? "created" : "rebuilt";
  return action.type === "create" ? "unchanged" : "removed";
}

/** Deletes every managed discount of the category. */
async function deleteDiscounts({ held, keepLock }: Input): Promise<void> {
  for (const id of [...held]) {
    await keepLock();
    try {
      await deleteQuantityDiscount(id);
    } catch (error) {
      if (!isUnknownOutcome(error)) throw error;
      const discounts = await fetchQuantityDiscounts().catch(() => {
        throw new UnknownDeleteError("Allegro nie odpowiedziało", 0);
      });
      if (discounts.some((discount) => discount.id === id)) throw error;
    }
    held.delete(id);
  }
}

/**
 * Creates the discount, with a shorter list when Allegro refuses offers (spec §4.2). False: fewer than two offers were
 * left, so there is nothing to create. When Allegro refuses for another reason, brings back the last accepted list and
 * throws. The intent of `first` is saved already.
 */
async function createAccepted(
  input: Input,
  list: {
    percentage: number;
    candidates: AllegroCategorisedOffer[];
    first: string[];
    acceptedOfferIds: string[];
    skippedBefore: QuantityDiscountCategory["skipped"];
  },
): Promise<boolean> {
  const { keepLock } = input;
  const { categoryId } = input.plan;
  const { percentage } = list;
  const refused = new Map<string, string>();
  let candidates = list.candidates;
  let offerIds = list.first;
  let refetches = 0;

  const allSkipped = () => [
    ...list.skippedBefore.filter(({ offerId }) => !refused.has(offerId)),
    ...skippedOf(refused),
  ];
  /** After a certain refusal: there is no discount, and the intent must not claim one that a person creates later. */
  const clearIntent = async () => {
    await keepLock();
    await saveDiscounts(categoryId, {
      promotionIds: [],
      takenOver: false,
      acceptedOfferIds: list.acceptedOfferIds,
      skipped: allSkipped(),
    });
  };

  /** The last accepted list, only with offers that are still active here. The category failed either way. */
  const restore = async () => {
    const active = new Set(candidates.map(({ id }) => id));
    const previous = list.acceptedOfferIds.filter((id) => active.has(id));
    if (previous.length < 2) return;
    await keepLock();
    await saveIntent(categoryId, [], { offerIds: previous, percentage });
    try {
      await create(input, previous, percentage, allSkipped());
    } catch (error) {
      if (error instanceof LockLostError) throw error;
      logFailure("restore", error, categoryId);
      if (error instanceof AllegroError && !isUnknownOutcome(error))
        await clearIntent();
    }
  };

  for (;;) {
    try {
      // Every offer skipped before was in this list, so only the ones refused now stay skipped.
      await create(input, offerIds, percentage, skippedOf(refused));
      return true;
    } catch (error) {
      if (!(error instanceof AllegroError) || isUnknownOutcome(error))
        throw error;
      logFailure("create", error, categoryId);
      const ended = isRefusal(error, "inactiveOffer");
      const taken = isRefusal(error, "offerTaken");
      if (taken) {
        // A POST of the previous delivery that got no answer may have been carried out only now.
        const own = await findByIntent(input, percentage);
        if (own) {
          await saveCreated(input, own, skippedOf(refused));
          return true;
        }
      }
      // An offer in another discount is not at fault: somebody has just created that discount.
      const named =
        ended || taken || refused.size > 0
          ? new Map<string, string | null>()
          : refusedOffers(error, offerIds);
      for (const [id, text] of named)
        refused.set(id, text ? quoteAllegro(text) : "Allegro odrzuciło ofertę");
      candidates = candidates.filter(({ id }) => !refused.has(id));
      await clearIntent();

      const active = ended ? await readActive(categoryId) : null;
      if (active) candidates = candidates.filter(({ id }) => active.has(id));
      const repeat =
        named.size > 0 || (active !== null && refetches++ < MAX_REFETCHES);
      if (!repeat) {
        await restore();
        throw error;
      }
      if (candidates.length < 2) return false;
      offerIds = orderOffers(candidates);
      await keepLock();
      await saveIntent(categoryId, [], { offerIds, percentage });
    }
  }
}

const skippedOf = (refused: ReadonlyMap<string, string>) =>
  [...refused].map(([offerId, reason]) => ({ offerId, reason }));

/** One POST of a list whose intent is saved, then the result in Firestore. Never repeats a POST. */
async function create(
  input: Input,
  offerIds: string[],
  percentage: number,
  skipped: QuantityDiscountCategory["skipped"],
): Promise<void> {
  await input.keepLock();
  let discount: AllegroQuantityDiscount;
  try {
    discount = await createQuantityDiscount({ offerIds, percentage });
  } catch (error) {
    if (!isUnknownOutcome(error)) throw error;
    logFailure("createWithoutAnswer", error, input.plan.categoryId);
    await wait(UNKNOWN_OUTCOME_WAIT_MS);
    const found = await findByIntent(input, percentage);
    // The intent stays: the discount may still appear, and the next run will know it.
    if (!found) throw error;
    discount = found;
  }
  await saveCreated(input, discount, skipped);
}

async function saveCreated(
  { plan, held, keepLock }: Input,
  discount: AllegroQuantityDiscount,
  skipped: QuantityDiscountCategory["skipped"],
): Promise<void> {
  held.add(discount.id);
  await keepLock();
  await saveDiscounts(plan.categoryId, {
    promotionIds: [discount.id],
    takenOver: false,
    acceptedOfferIds: discount.offerIds,
    skipped,
  });
}

/** Looks for the discount of a POST without an answer, by the same rule as the next run would. */
async function findByIntent(
  { plan, offers }: Input,
  percentage: number,
): Promise<AllegroQuantityDiscount | undefined> {
  try {
    const discounts = await fetchQuantityDiscounts();
    const plans = planCategories({
      settings: { percentage, excludedCategoryIds: [] },
      categories: await readCategories(),
      discounts,
      offers,
    });
    const deleted = new Set(plan.owned.map(({ id }) => id));
    const found = plans
      .find(({ categoryId }) => categoryId === plan.categoryId)
      ?.owned.find(({ id }) => !deleted.has(id));
    return discounts.find(({ id }) => id === found?.id);
  } catch (error) {
    logFailure("findByIntent", error, plan.categoryId);
    return undefined;
  }
}

/** After a refusal of an offer that has ended. Null when Allegro does not answer. */
async function readActive(categoryId: string): Promise<Set<string> | null> {
  try {
    await wait(ENDED_OFFER_WAIT_MS);
    const offers = await fetchCategorisedOffers();
    return new Set(
      offers
        .filter((offer) => offer.categoryId === categoryId)
        .map(({ id }) => id),
    );
  } catch (error) {
    logFailure("readActive", error, categoryId);
    return null;
  }
}
