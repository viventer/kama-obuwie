import { z } from "zod";
import type { CategoryPlan } from "./plan";

export const MIN_PERCENTAGE = 15;
export const MAX_PERCENTAGE = 30;
/** Allegro refuses a longer list. */
export const MAX_DISCOUNT_OFFERS = 1000;

const TimeSchema = z.iso.datetime({ offset: true });
const CountSchema = z.number().int().min(0);
const CategoryIdSchema = z.string().regex(/^\d+$/);
const PercentageSchema = z
  .number()
  .int()
  .min(MIN_PERCENTAGE)
  .max(MAX_PERCENTAGE);
const OfferIdsSchema = z.array(z.string()).max(MAX_DISCOUNT_OFFERS);

// ---------- Firestore ----------

/** The numbers of categories in the last finished run. */
export const LastRunSchema = z.object({
  at: TimeSchema,
  created: CountSchema,
  rebuilt: CountSchema,
  removed: CountSchema,
  failed: CountSchema,
  unchanged: CountSchema,
  /** Why the run stopped before its end, in Polish. The counts are then those of the part that was done. */
  error: z.string().nullable(),
});
export type LastRun = z.output<typeof LastRunSchema>;

/**
 * `quantityDiscountSettings/main`. Each action writes only its own field, so any of them can be missing. No document
 * gives the defaults.
 */
export const QuantityDiscountSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  percentage: PercentageSchema.default(MIN_PERCENTAGE),
  excludedCategoryIds: z.array(CategoryIdSchema).default([]),
  updatedAt: TimeSchema.nullable().default(null),
  /** The id of the user. */
  updatedBy: z.string().nullable().default(null),
  lastRun: LastRunSchema.nullable().default(null),
});
export type QuantityDiscountSettings = z.output<
  typeof QuantityDiscountSettingsSchema
>;

/** An offer that Allegro refused in a list. It tries again at the next rebuild of the category. */
export const SkippedOfferSchema = z.object({
  offerId: z.string(),
  /** In Polish, shown on the page. */
  reason: z.string(),
});

/** Saved before the first DELETE of a rebuild: a discount created without an answer is recognised by it. */
export const PendingSchema = z.object({
  offerIds: OfferIdsSchema,
  percentage: PercentageSchema,
  at: TimeSchema,
});

/** `quantityDiscounts/<categoryId>`, `categoryId` is the id of the document. */
export const QuantityDiscountCategorySchema = z.object({
  categoryId: z.string(),
  /** The managed discounts. One of them may no longer exist at Allegro. */
  promotionIds: z.array(z.string()).default([]),
  /** `promotionIds` were created by a person and taken over, and no run has replaced them yet. */
  takenOver: z.boolean().default(false),
  /** The last list Allegro accepted, in its order. After a take-over the offers of the discounts taken over. */
  acceptedOfferIds: OfferIdsSchema.default([]),
  skipped: z.array(SkippedOfferSchema).default([]),
  pending: PendingSchema.nullable().default(null),
  /** When `promotionIds` were written. An intent does not change it. */
  updatedAt: TimeSchema.nullable().default(null),
});
export type QuantityDiscountCategory = z.output<
  typeof QuantityDiscountCategorySchema
>;

// ---------- Actions ----------

export const SetAutomationSchema = z.object({ enabled: z.boolean() });
export const SetPercentageSchema = z.object({ percentage: PercentageSchema });
export const SetCategoryExcludedSchema = z.object({
  categoryId: CategoryIdSchema,
  excluded: z.boolean(),
});
export const TakeOverSchema = z.object({
  categoryIds: z.array(CategoryIdSchema).min(1),
});

export type SetAutomationInput = z.output<typeof SetAutomationSchema>;
export type SetPercentageInput = z.output<typeof SetPercentageSchema>;
export type SetCategoryExcludedInput = z.output<
  typeof SetCategoryExcludedSchema
>;
export type TakeOverInput = z.output<typeof TakeOverSchema>;

// ---------- Data of the page ----------

/** Read without Allegro, so the settings show at once. */
export type QuantityDiscountsSettingsView = Pick<
  QuantityDiscountSettings,
  "enabled" | "percentage" | "lastRun"
> & {
  /** A run works or waits in the queue. The page then does not read the table. */
  running: boolean;
};

export type QuantityDiscountsTable = {
  /** In the order of the page (spec §3.1). `name`: "Damskie › Sandały", or the id when Allegro gave no name. */
  categories: { name: string; plan: CategoryPlan }[];
  /** Categories by what the next run does. `unchanged` also counts those it cannot change. */
  changes: {
    create: number;
    rebuild: number;
    remove: number;
    unchanged: number;
  };
};

/** `error`: why Allegro could not be read, in Polish. */
export type QuantityDiscountsTableView =
  | QuantityDiscountsTable
  | { error: string };
