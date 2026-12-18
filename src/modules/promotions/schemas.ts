import { z } from "zod";
import { RootCategoryValues } from "@/modules/catalog/schemas";

/** `BackgroundOperation.type` of switching highlights on. The panel filters its actions by it. */
export const HIGHLIGHT_OPERATION_TYPE = "highlights";
/** One 10-day highlight (`emphasized10d`) in the shoe categories, gross. */
export const HIGHLIGHT_COST_GROSZE = 590;
export const HIGHLIGHT_DAYS = 10;
/**
 * `ItemResult.text` of an offer that a highlight already ran on, so nothing was bought. The other success of the
 * operation costs HIGHLIGHT_COST_GROSZE: the page tells them apart by this text.
 */
export const ALREADY_HIGHLIGHTED_RESULT = "Już była wyróżniona";

/** A calendar day in Europe/Warsaw, `YYYY-MM-DD`. */
const DaySchema = z.iso.date();
const TimeSchema = z.iso.datetime({ offset: true });
const CountSchema = z.number().int().min(0);

// ---------- Data of the page ----------

/** One size of a colour. Its numbers cover the last 30 days, except `pairs` and `watchers`, which are current. */
export const PromotionOfferSchema = z.object({
  /** The active Allegro offer of the size. Null when there is none: the size then has no score and cannot be chosen. */
  offerId: z.string().nullable(),
  /** As in our offer, also a double size: "34-35". */
  size: z.string(),
  pairs: CountSchema,
  /** Orders, not pairs. A size without an active offer can have some. */
  orders: CountSchema,
  visits: CountSchema,
  watchers: CountSchema,
  /** A base package runs on the offer now, whoever switched it on. */
  highlighted: z.boolean(),
});

/**
 * The last highlight of a colour, also one switched on outside the panel. `sales` are the orders of the whole colour
 * during it.
 */
export const ColourHighlightSchema = z.discriminatedUnion("state", [
  z.object({
    /** At least one size has `highlighted: true`. */
    state: z.literal("running"),
    /** The end of the paid period, the latest one when several sizes are highlighted. Null when Allegro gives none. */
    endsOn: DaySchema.nullable(),
    sales: CountSchema,
  }),
  z.object({
    state: z.literal("ended"),
    /** Null: Allegro says only that there was a highlight (no access to billing, or too old). */
    endedOn: DaySchema.nullable(),
    sales: CountSchema.nullable(),
  }),
]);

/**
 * One colour with its statistics of the last 30 days. Values that follow from the others are not stored, so they cannot
 * disagree: the score, the season and "new" come from `rules`, the conversion shown is `orders / visits`.
 */
export const PromotionColourSchema = z.object({
  /** Id of the `offers` document. */
  id: z.string(),
  /** Brand and manufacturer code. The same string in every colour of the model: the rules group by it. */
  model: z.string(),
  /** Category label for background actions. */
  name: z.string(),
  sku: z.string().optional(),
  colour: z.string(),
  imageUrl: z.string().nullable(),
  /** Our category. Null when the product has none. `rules` map it to the season. */
  category: z
    .object({ rootCategory: z.enum(RootCategoryValues), name: z.string() })
    .nullable(),
  /** Null in old offers without a date. */
  createdOn: DaySchema.nullable(),
  /** Distinct orders: one order with two sizes counts once, so it can be less than the sum of the sizes. */
  orders: CountSchema,
  /** The sum of the sizes. */
  visits: CountSchema,
  /** Null: never highlighted. */
  highlight: ColourHighlightSchema.nullable(),
  /** Every size of the model in order, also without pairs or an offer: neighbours are found by position. */
  sizes: z.array(PromotionOfferSchema),
});

/**
 * A running highlight that Allegro will renew for money, or whose end is not confirmed. Also an `intent` of the panel
 * whose offer is in no active background action: a person settled it ("Wykonało się") or the action is gone, so
 * nobody has switched the renewal off.
 */
export const RenewalWarningSchema = z.object({
  offerId: z.string(),
  /** Ready to show: "Norden TX-42, czarny, rozmiar 43". The offer may be missing from `colours`. */
  name: z.string(),
  renewsOn: DaySchema.nullable(),
  /** Null when not known, e.g. another package chosen on Allegro. */
  costGrosze: CountSchema.nullable(),
  source: z.enum(["panel", "allegro"]),
});

/** Everything the page needs. Offers in running background actions are not here: F9 knows them. */
export const PromotionViewSchema = z.object({
  /** Today in Warsaw. Pass it to the rules, so the server and the browser count the same scores. */
  date: DaySchema,
  /** The last complete data from Allegro. Null: there was none yet, `colours` is empty. */
  data: z
    .object({
      /**
       * The moment BEFORE the first read from Allegro. A highlight switched on while the refresh was reading is later,
       * so it is added to the data and not lost.
       */
      fetchedAt: TimeSchema,
      /** Full days since then. From 1 the page says that the data is old. */
      ageDays: CountSchema,
    })
    .nullable(),
  /** The last refresh. `failed` keeps the previous `data`. */
  refresh: z.discriminatedUnion("status", [
    z.object({ status: z.literal("idle") }),
    z.object({ status: z.literal("running"), startedAt: TimeSchema }),
    z.object({
      status: z.literal("failed"),
      failedAt: TimeSchema,
      /** In Polish, ready to show. */
      reason: z.string(),
    }),
  ]),
  /** With the highlights switched on from the panel after `data.fetchedAt`. */
  colours: z.array(PromotionColourSchema),
  /** Offer ids in the order shown, at most one per colour. */
  proposals: z.object({
    fresh: z.array(z.string()),
    proven: z.array(z.string()),
  }),
  warnings: z.object({
    renewals: z.array(RenewalWarningSchema),
    /** Categories of `colours` missing from the season sheet. The rules count them as an average month. */
    categoriesWithoutSeason: z.array(z.string()),
    /** False: no access to billing, so the dates and sales of highlights from before the panel are unknown. */
    billingAccess: z.boolean(),
  }),
});

// ---------- Inputs of the actions ----------

const OfferIdInputSchema = z.string().regex(/^\d{1,20}$/);

/**
 * Only ids: the server takes names, sizes and prices from its own data and checks every offer again. Offers removed in
 * the confirmation are not sent.
 */
export const EnableHighlightsSchema = z.object({
  /** `crypto.randomUUID()`, made once per opened confirmation, so a double click starts one action. */
  id: z.uuid(),
  offerIds: z
    .array(OfferIdInputSchema)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length),
});

export const DisableRenewalSchema = z.object({ offerId: OfferIdInputSchema });

/**
 * Settings of the background action. The item key is the Allegro offer id, so F9 locks the offer for everyone. Only
 * identity is kept here, for the history; the state of an offer is read fresh.
 */
export const HighlightSettingsSchema = z.object({
  offers: z.record(
    z.string(),
    z.object({ colourId: z.string(), size: z.string() }),
  ),
});

// ---------- Firestore ----------

export const PROMOTION_HIGHLIGHTS_COLLECTION = "promotionHighlights";

/**
 * A `promotionHighlights` document: one highlight of one offer. A highlight from the panel has the id
 * `<actionId>_<offerId>`, so every attempt finds its own intent.
 *
 * `intent` is saved BEFORE the paid request: after a lost answer it tells that a running package was bought by this
 * action and must not be bought again. The refresh, which finds a running package, completes the document of the panel
 * instead of adding another one, and never overwrites newer fields saved by the operation.
 */
export const PromotionHighlightSchema = z.object({
  offerId: z.string(),
  /** Null when the Allegro offer does not match any of our colours. */
  colourId: z.string().nullable(),
  size: z.string().nullable(),
  /**
   * `intent`: perhaps on. `on`: Allegro confirmed the highlight, also one that has ended. `off`: not bought, or an intent
   * older than a highlight that nobody can settle any more.
   */
  state: z.enum(["intent", "on", "off"]),
  /** When the paid request was about to be sent. Null outside the panel. */
  intentAt: TimeSchema.nullable(),
  startsAt: TimeSchema.nullable(),
  endsAt: TimeSchema.nullable(),
  /** Allegro confirmed that the highlight ends without a renewal. */
  expiryConfirmed: z.boolean(),
  /**
   * When Allegro last confirmed it. A renewal found by a refresh that started before this moment is out of date. A later
   * refresh can find the renewal switched on again at Allegro, so `expiryConfirmed` alone hides nothing.
   */
  expiryConfirmedAt: TimeSchema.nullable(),
  source: z.enum(["panel", "allegro", "billing"]),
  costGrosze: CountSchema.nullable(),
  /** The background action. Null outside the panel. */
  actionId: z.string().nullable(),
  /** Who chose "Nie wykonało się, ponów": F9 forgets it after 7 days. */
  decidedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
});

export type PromotionOffer = z.infer<typeof PromotionOfferSchema>;
export type ColourHighlight = z.infer<typeof ColourHighlightSchema>;
export type PromotionColour = z.infer<typeof PromotionColourSchema>;
export type RenewalWarning = z.infer<typeof RenewalWarningSchema>;
export type PromotionView = z.infer<typeof PromotionViewSchema>;
export type EnableHighlightsInput = z.output<typeof EnableHighlightsSchema>;
export type DisableRenewalInput = z.output<typeof DisableRenewalSchema>;
export type HighlightSettings = z.output<typeof HighlightSettingsSchema>;
export type PromotionHighlight = z.infer<typeof PromotionHighlightSchema>;
