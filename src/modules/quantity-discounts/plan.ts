import type { AllegroQuantityDiscount } from "@/integrations/allegro/quantity-discounts";
import {
  MAX_DISCOUNT_OFFERS,
  type QuantityDiscountCategory,
  type QuantityDiscountSettings,
  type QuantityDiscountsTable,
} from "./schemas";

// What a run does with every category (spec §4). The page and the run use this one function, so what the page announces
// is what the run does.

/** A discount may be created a little before its intent: the clocks of Allegro and ours differ. */
const INTENT_MARGIN_MS = 60_000;
/** Our own POST follows the intent within a few minutes. A later discount was created by a person. */
const INTENT_LIFE_MS = 10 * 60_000;
/** The discount is always on the second item. */
const FOR_EACH_QUANTITY = 2;

export type PlannedOffer = { id: string; name: string; categoryId: string };

type PlannedDiscount = Pick<
  AllegroQuantityDiscount,
  "id" | "kind" | "percentage" | "forEachQuantity" | "suspended"
> & { offerCount: number };

export type RebuildReason =
  /** An offer of the discount is now in another category. */
  | "moved_offer"
  | "several"
  | "percentage"
  /** Not on the second item, or on one offer only: possible after a take-over. */
  | "threshold"
  /** `uncovered` is not empty. */
  | "new_offers";

export type CategoryAction =
  | {
      type: "none";
      reason:
        | "up_to_date"
        | "excluded"
        | "manual"
        | "too_few"
        /** Without `skipped` fewer than two offers are left, so a discount cannot be created. */
        | "too_few_accepted";
    }
  /** `percentage` is the new one. The list is every active offer of the category without `blocked`. */
  | { type: "create"; percentage: number }
  | { type: "rebuild"; percentage: number; reasons: RebuildReason[] }
  | { type: "remove" }
  | { type: "error"; reason: "too_many_offers" };

export type CategoryPlan = {
  categoryId: string;
  excluded: boolean;
  activeOfferIds: string[];
  /** Managed discounts that exist at Allegro, also one recognised by the intent and not saved yet. */
  owned: (PlannedDiscount & {
    /** Created by a person and not replaced by a run yet. */
    takenOver: boolean;
  })[];
  /** Discounts from outside the system with an active offer of this category. */
  manual: (PlannedDiscount & {
    /** Other categories of its active offers. Each of them has its own plan in the result. */
    otherCategoryIds: string[];
  })[];
  /** The discounts in `manual` are why nothing happens, and none of them covers another category. */
  canTakeOver: boolean;
  /** Active offers outside the discount that Allegro refused before. */
  skipped: { offerId: string; name: string; reason: string }[];
  /**
   * Active offers that came from another category, which cannot give them back (it also has a manual discount, or too
   * many offers). Allegro would refuse the whole list with one of them, so they are never sent.
   */
  blocked: { offerId: string; name: string; categoryId: string }[];
  /** Active offers of the category in none of `owned` and `manual`, without `skipped` and `blocked`. */
  uncovered: string[];
  action: CategoryAction;
};

/**
 * The plan of every category with an active offer or a managed discount, in the order to carry it out. Pass the whole
 * lists from Allegro: a missing offer or discount gives a wrong plan.
 */
export function planCategories({
  settings,
  categories,
  discounts,
  offers,
}: {
  settings: Pick<
    QuantityDiscountSettings,
    "percentage" | "excludedCategoryIds"
  >;
  categories: QuantityDiscountCategory[];
  discounts: AllegroQuantityDiscount[];
  offers: PlannedOffer[];
}): CategoryPlan[] {
  const categoryOf = new Map(
    offers.map(({ id, categoryId }) => [id, categoryId]),
  );
  const documents = new Map(categories.map((doc) => [doc.categoryId, doc]));
  const offersBy = groupBy(offers, (offer) => [offer.categoryId]);

  const owners = new Map(
    discounts.map((discount) => [discount, ownerOf(discount, categories)]),
  );
  const ownedBy = groupBy(discounts, (discount) => {
    const owner = owners.get(discount);
    return owner ? [owner.categoryId] : [];
  });
  const manualBy = groupBy(
    discounts.filter((discount) => !owners.get(discount)),
    (discount) => activeCategories(discount, categoryOf),
  );

  const categoryIds = [
    ...new Set([...offersBy.keys(), ...ownedBy.keys()]),
  ].sort();
  const planAll = (holders: ReadonlyMap<string, string>) =>
    categoryIds.map((categoryId) =>
      planCategory({
        categoryId,
        document: documents.get(categoryId),
        percentage: settings.percentage,
        excluded: settings.excludedCategoryIds.includes(categoryId),
        offers: offersBy.get(categoryId) ?? [],
        owned: ownedBy.get(categoryId) ?? [],
        manual: manualBy.get(categoryId) ?? [],
        categoryOf,
        holders,
      }),
    );
  // Whether a category gives its moved offers back does not depend on what is blocked, so the second pass is final.
  const holders = new Map<string, string>();
  for (const plan of planAll(holders)) {
    if (releases(plan)) continue;
    for (const { offerIds } of ownedBy.get(plan.categoryId) ?? [])
      for (const id of offerIds) holders.set(id, plan.categoryId);
  }
  const plans = planAll(holders);
  return inOrderOfExecution(plans, ownedBy, categoryOf);
}

/** The category that manages the discount: by the saved id, else by the intent of an interrupted rebuild (spec §4.1). */
function ownerOf(
  discount: AllegroQuantityDiscount,
  categories: QuantityDiscountCategory[],
): QuantityDiscountCategory | undefined {
  return (
    categories.find(({ promotionIds }) => promotionIds.includes(discount.id)) ??
    categories.find(({ pending }) => matchesIntent(discount, pending))
  );
}

function matchesIntent(
  discount: AllegroQuantityDiscount,
  pending: QuantityDiscountCategory["pending"],
): boolean {
  if (pending === null || discount.createdAt === null) return false;
  const sinceIntent = Date.parse(discount.createdAt) - Date.parse(pending.at);
  return (
    discount.kind === "cross" &&
    discount.forEachQuantity === FOR_EACH_QUANTITY &&
    discount.percentage === pending.percentage &&
    sinceIntent >= -INTENT_MARGIN_MS &&
    sinceIntent <= INTENT_LIFE_MS &&
    // An empty list (every offer has ended) would fit any intent, and the discount may be a manual one.
    discount.offerIds.length > 0 &&
    discount.offerIds.every((id) => pending.offerIds.includes(id))
  );
}

function planCategory(input: {
  categoryId: string;
  document: QuantityDiscountCategory | undefined;
  percentage: number;
  excluded: boolean;
  offers: PlannedOffer[];
  owned: AllegroQuantityDiscount[];
  manual: AllegroQuantityDiscount[];
  categoryOf: Map<string, string>;
  /** Offer → the category that holds it in its discount and will not give it back in this run. */
  holders: ReadonlyMap<string, string>;
}): CategoryPlan {
  const { categoryId, document, excluded, offers, owned, manual, categoryOf } =
    input;
  const covered = new Set(
    [...owned, ...manual].flatMap(({ offerIds }) => offerIds),
  );
  const refusals = new Map(
    document?.skipped.map(({ offerId, reason }) => [offerId, reason]),
  );
  const blocked = offers.flatMap(({ id, name }) => {
    const holder = input.holders.get(id);
    return holder === undefined || holder === categoryId
      ? []
      : [{ offerId: id, name, categoryId: holder }];
  });
  const blockedIds = new Set(blocked.map(({ offerId }) => offerId));
  const outside = offers.filter(
    ({ id }) => !covered.has(id) && !blockedIds.has(id),
  );
  const uncovered = outside
    .filter(({ id }) => !refusals.has(id))
    .map(({ id }) => id);

  const action = chooseAction({
    percentage: input.percentage,
    excluded,
    active: offers.length,
    available: offers.length - blocked.length,
    refused: outside.length - uncovered.length,
    owned,
    hasManual: manual.length > 0,
    hasMoved: owned.some((discount) =>
      activeCategories(discount, categoryOf).some((id) => id !== categoryId),
    ),
    hasUncovered: uncovered.length > 0,
  });
  const manualPlans = manual.map((discount) => ({
    ...describe(discount),
    otherCategoryIds: activeCategories(discount, categoryOf).filter(
      (id) => id !== categoryId,
    ),
  }));
  return {
    categoryId,
    excluded,
    activeOfferIds: offers.map(({ id }) => id),
    owned: owned.map((discount) => ({
      ...describe(discount),
      takenOver:
        !!document?.takenOver && document.promotionIds.includes(discount.id),
    })),
    manual: manualPlans,
    canTakeOver:
      action.type === "none" &&
      action.reason === "manual" &&
      offers.length <= MAX_DISCOUNT_OFFERS &&
      manualPlans.every(({ otherCategoryIds }) => !otherCategoryIds.length),
    skipped: outside.flatMap(({ id, name }) => {
      const reason = refusals.get(id);
      return reason === undefined ? [] : [{ offerId: id, name, reason }];
    }),
    blocked,
    uncovered,
    action,
  };
}

/** The table of spec §4, row by row: the first one that fits wins. */
function chooseAction(input: {
  percentage: number;
  excluded: boolean;
  active: number;
  /** Active offers without the blocked ones. */
  available: number;
  /** Offers of `available` that Allegro refused before. */
  refused: number;
  owned: AllegroQuantityDiscount[];
  hasManual: boolean;
  hasMoved: boolean;
  hasUncovered: boolean;
}): CategoryAction {
  const { percentage, excluded, active, available, owned, hasManual } = input;
  const tooMany: CategoryAction = { type: "error", reason: "too_many_offers" };
  const reasons: RebuildReason[] = [];
  if (input.hasMoved) reasons.push("moved_offer");
  if (owned.length > 1) reasons.push("several");
  if (owned.some((discount) => discount.percentage !== percentage))
    reasons.push("percentage");
  if (
    owned.some(
      ({ kind, forEachQuantity }) =>
        kind === "single" || forEachQuantity !== FOR_EACH_QUANTITY,
    )
  )
    reasons.push("threshold");
  if (input.hasUncovered) reasons.push("new_offers");

  if (input.hasMoved && !hasManual) {
    if (available < 2 || excluded) return { type: "remove" };
    if (active > MAX_DISCOUNT_OFFERS) return tooMany;
    return { type: "rebuild", percentage, reasons };
  }
  if (excluded) {
    return owned.length > 0
      ? { type: "remove" }
      : { type: "none", reason: "excluded" };
  }
  if (hasManual) return { type: "none", reason: "manual" };
  if (available < 2) return { type: "none", reason: "too_few" };
  if (active > MAX_DISCOUNT_OFFERS) return tooMany;
  if (owned.length === 0)
    return available - input.refused < 2
      ? { type: "none", reason: "too_few_accepted" }
      : { type: "create", percentage };
  return reasons.length > 0
    ? { type: "rebuild", percentage, reasons }
    : { type: "none", reason: "up_to_date" };
}

/**
 * An offer can be in one discount only, so the category that gives a moved offer back goes before the one that takes
 * it. Categories with moved offers go first, and among them (A takes from B, B takes from C) the giving one.
 */
function inOrderOfExecution(
  plans: CategoryPlan[],
  ownedBy: Map<string, AllegroQuantityDiscount[]>,
  categoryOf: Map<string, string>,
): CategoryPlan[] {
  const byId = new Map(plans.map((plan) => [plan.categoryId, plan]));
  const givers = new Map<string, Set<string>>();
  for (const [giver, discounts] of ownedBy) {
    for (const taker of discounts.flatMap((discount) =>
      activeCategories(discount, categoryOf),
    )) {
      if (taker === giver || !releases(byId.get(giver))) continue;
      givers.set(taker, (givers.get(taker) ?? new Set()).add(giver));
    }
  }

  const ordered = new Set<CategoryPlan>();
  const visited = new Set<string>();
  const visit = (categoryId: string) => {
    if (visited.has(categoryId)) return;
    visited.add(categoryId);
    for (const giver of givers.get(categoryId) ?? []) visit(giver);
    const plan = byId.get(categoryId);
    if (plan) ordered.add(plan);
  };
  for (const giver of [...givers.values()].flatMap((set) => [...set]).sort())
    visit(giver);
  for (const { categoryId } of plans) visit(categoryId);
  return [...ordered];
}

const releases = (plan: CategoryPlan | undefined): boolean =>
  plan?.action.type === "rebuild" || plan?.action.type === "remove";

/** The categories of the active offers of a discount. Allegro may still list an offer that has just ended. */
function activeCategories(
  { offerIds }: AllegroQuantityDiscount,
  categoryOf: Map<string, string>,
): string[] {
  return [...new Set(offerIds.flatMap((id) => categoryOf.get(id) ?? []))];
}

const describe = ({
  id,
  kind,
  percentage,
  forEachQuantity,
  suspended,
  offerIds,
}: AllegroQuantityDiscount): PlannedDiscount => ({
  id,
  kind,
  percentage,
  forEachQuantity,
  suspended,
  offerCount: offerIds.length,
});

function groupBy<T>(
  items: readonly T[],
  keysOf: (item: T) => string[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    for (const key of keysOf(item)) {
      const group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
  }
  return groups;
}

/** The table of the page: first the categories that change or need a decision, then the rest, both by name. */
export function buildTable(
  plans: CategoryPlan[],
  names: ReadonlyMap<string, string>,
): QuantityDiscountsTable {
  const changes = { create: 0, rebuild: 0, remove: 0, unchanged: 0 };
  for (const { action } of plans) {
    if (action.type === "none" || action.type === "error")
      changes.unchanged += 1;
    else changes[action.type] += 1;
  }
  const rank = ({ action }: CategoryPlan) =>
    action.type === "none" && action.reason !== "manual" ? 1 : 0;
  return {
    categories: plans
      .map((plan) => ({
        name: names.get(plan.categoryId) ?? plan.categoryId,
        plan,
      }))
      .sort(
        (a, b) =>
          rank(a.plan) - rank(b.plan) || a.name.localeCompare(b.name, "pl"),
      ),
    changes,
  };
}
