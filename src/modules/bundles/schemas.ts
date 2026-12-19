import { z } from "zod";
import { SeasonSchema, SHOE_ROOT_CATEGORIES } from "@/modules/catalog/schemas";

// The contracts of shoe bundles on Allegro (F6): docs/new-version/features/F6-zestawy-obuwia/spec.md.

/** `BackgroundOperation.type`. The page filters its actions by them. */
export const CHECK_OPERATION_TYPE = "bundle-check";
export const PUBLISH_OPERATION_TYPE = "bundle-publish";
/** The only item of a check. One constant key, so F9 refuses a second check while one works. */
export const CHECK_ITEM_KEY = "check";

/** With the category of the new model. Below the minimum a proposal cannot be published. */
export const MIN_CATEGORIES = 3;
export const MAX_CATEGORIES = 5;
export const MAX_MODELS_IN_SLOT = 2;
/** The limit of Allegro. A bigger new model is split into several bundles. */
export const MAX_OFFERS_IN_SLOT = 30;

const CountSchema = z.number().int().min(0);
/** `LinkedColour.modelKey`. */
const ModelKeySchema = z.string().regex(/^m[0-9a-f]{16}$/);
const OfferIdSchema = z.string().regex(/^\d{1,20}$/);

// ---------- Models ----------

/** A category of the panel. Names with the root ("Botki damskie"): `getCategoryDisplayName`. */
export const BundleCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  rootCategory: z.enum(SHOE_ROOT_CATEGORIES),
  /** Two categories of the panel with the same one count as one category of a bundle. */
  allegroCategoryId: z.string(),
  /** Empty: never chosen by the panel. The picker shows "poza sezonem" when the season of the check is not here. */
  seasons: z.array(SeasonSchema),
});

/** One shoe with all its colours. */
export const BundleModelSchema = z.object({
  key: ModelKeySchema,
  /** "Norvik 415" */
  name: z.string(),
  category: BundleCategorySchema,
  imageUrl: z.string().nullable(),
  /** Every size the model was made in, in order. One without an offer below is shown as not available. */
  sizes: z.array(z.string()),
  /** Colours with at least one offer. Only active offers with pairs are here: their number is "18 ofert". */
  colours: z.array(
    z.object({
      name: z.string(),
      offers: z
        .array(
          z.object({
            offerId: OfferIdSchema,
            size: z.string(),
            pairs: CountSchema.min(1),
          }),
        )
        .min(1),
    }),
  ),
  /** When its first colour was listed, a day in Warsaw ("od 8 gru"). Null when not known. */
  listedOn: z.iso.date().nullable(),
});

/** A model that can be added to a bundle of another one: the choice in the windows "Zmień" and "Dodaj". */
export const CandidateSchema = BundleModelSchema.extend({
  /** The bundles on Allegro it is in, in any slot. Proposals are not counted. */
  bundleCount: CountSchema,
});

// ---------- Proposals ----------

/** One category next to the new model. Its models are in `candidates` of the same check. */
export const ProposalSlotSchema = z.object({
  category: BundleCategorySchema,
  modelKeys: z.array(ModelKeySchema).min(1).max(MAX_MODELS_IN_SLOT),
  /**
   * The offers that go to the bundle: every size of the best available colours, within the limit. Counted by the
   * server when the proposal is made or changed. Publishing only leaves out those that have sold out since.
   */
  offerIds: z.array(OfferIdSchema).min(1).max(MAX_OFFERS_IN_SLOT),
});

/** One bundle to create. A model with over 30 offers has several, with the same slots. */
export const ProposalPartSchema = z.object({
  /** From 1. Never changes, so "zestaw 2 z 2" stays 2 after the first one is published. */
  number: z.number().int().min(1),
  /** Whole colours: "Zestaw 1: czarny, granatowy, szary". */
  colours: z.array(z.string()).min(1),
  /** The offers of the new model in this bundle. */
  offerIds: z.array(OfferIdSchema).min(1).max(MAX_OFFERS_IN_SLOT),
  /**
   * The offers of the new model sent in the last attempt, without those that had sold out. `verify` compares the
   * bundle on Allegro with them. Null before the first attempt.
   */
  sentOfferIds: z.array(OfferIdSchema).min(1).nullable(),
  /** The version of the proposal sent in the last attempt. An older one than now: the bundle is without the change. */
  sentVersion: z.number().int().min(1).nullable(),
  published: z.boolean(),
});

/** An automatic bundle of Allegro that is displayed in the new model. It is deleted before ours is created. */
export const AutomaticBundleSchema = z.object({
  id: z.string(),
  /** What it offers with the model, e.g. "pasta do butów czarna 75 ml". */
  with: z.string(),
  /** The offers of the new model that display it: which parts of a split model are left without any after the delete. */
  offerIds: z.array(OfferIdSchema).min(1),
  /**
   * Deleted by a publishing of this check, also of another model or part. The page does not announce its delete any
   * more, and publishing does not delete it again: one that is there anyway was not shown in the confirmation.
   */
  deleted: z.boolean(),
  /**
   * Other models that display it and will be left without a bundle. `key` is null for an offer that matches no model
   * of the panel. One that gets a bundle in the same action is not left without one: the confirmation checks the key.
   */
  otherModels: z.array(
    z.object({
      key: ModelKeySchema.nullable(),
      /** "Trzewiki męskie Norvik 812" */
      name: z.string(),
    }),
  ),
});

export const ProposalSchema = z.object({
  /** The key of the new model. */
  key: ModelKeySchema,
  /** Grows with every change made by a person. A change and the start of publishing send the number they saw. */
  version: z.number().int().min(1),
  /** Changed by a person: a new check would lose it. */
  edited: z.boolean(),
  /** The tab: "Nowe", "Starsze bez zestawu", "Wymagają uwagi". */
  list: z.enum(["new", "older", "attention"]),
  /** Only the offers that need a bundle: those in `coveredOffers` are left out, so the parts hold exactly these. */
  model: BundleModelSchema,
  /** Sizes that already display our bundle: "Rozmiary 41–44 mają już Wasz zestaw". With several colours name them. */
  coveredOffers: z.array(z.object({ colour: z.string(), size: z.string() })),
  /** The other categories, at most four. With fewer than two it cannot be published. */
  slots: z.array(ProposalSlotSchema).max(MAX_CATEGORIES - 1),
  /** Two proposals can name the same bundle: count ids, not entries. */
  automaticBundles: z.array(AutomaticBundleSchema),
  parts: z.array(ProposalPartSchema).min(1),
});

// ---------- The check ----------

/** Our bundle that nobody can buy, because every offer of one of its slots is gone. One row per model and bundle. */
export const BrokenBundleSchema = z.object({
  bundleId: z.string(),
  modelName: z.string(),
  /** Null when the model has no category in the panel. */
  category: BundleCategorySchema.nullable(),
  /** The active offers of the model that display the bundle. */
  offerCount: CountSchema,
  soldOut: z
    .array(
      z.object({
        /** "Kapcie". Null for products that are not our shoes, e.g. accessories. */
        category: z.string().nullable(),
        /** "Domisia 301", "pasta do butów bezbarwna 75 ml" */
        products: z.array(z.string()),
      }),
    )
    .min(1),
  /** "Otwórz w Allegro". */
  href: z.url(),
});

export const CheckSummarySchema = z.object({
  /** The id of its background action. */
  id: z.uuid(),
  season: SeasonSchema,
  by: z.object({ id: z.string(), name: z.string() }),
  finishedAt: z.iso.datetime({ offset: true }),
  /** Shoe categories that are never chosen, because nobody set their season. */
  categoriesWithoutSeason: z.array(
    BundleCategorySchema.pick({ id: true, name: true, rootCategory: true }),
  ),
  /** "pominięto 3 modele bez kategorii" */
  modelsWithoutCategory: CountSchema,
  brokenBundles: z.array(BrokenBundleSchema),
});

/** Everything the page needs. The progress and the results of the actions come from F9, as on the highlights page. */
export const BundlesViewSchema = z.object({
  /** By today's date, chosen before the first check. */
  defaultSeason: SeasonSchema,
  /** The last check that went well. Null: there was none in the last 24 hours, the lists are empty. */
  check: CheckSummarySchema.nullable(),
  /** The check of F9. `failed` only when it is newer than `check`; the older proposals stay, the page shows the error. */
  checkState: z.discriminatedUnion("status", [
    z.object({ status: z.literal("idle") }),
    z.object({ status: z.literal("running") }),
    z.object({
      status: z.literal("failed"),
      failedAt: z.iso.datetime({ offset: true }),
      /** For "Spróbuj ponownie". */
      season: SeasonSchema,
    }),
  ]),
  /**
   * In the order shown, without the proposals whose every part is published. None left and `check` not null: the empty
   * state "Wszystkie modele mają już zestaw".
   */
  proposals: z.array(ProposalSchema),
  candidates: z.array(CandidateSchema),
  /** Item keys of the parts being published now: their proposals are locked. Read with `parsePartItemKey`. */
  publishingItemKeys: z.array(z.string()),
});

// ---------- Inputs of the actions ----------
//
// Only keys and versions: the server takes offers and the bundles to delete from its own data.

const ActionIdSchema = z.uuid();

export const StartCheckSchema = z.object({
  /** `crypto.randomUUID()`, made once per click, so a double click starts one check. It becomes `CheckSummary.id`. */
  id: ActionIdSchema,
  season: SeasonSchema,
  /** The edited proposals the person saw and agreed to lose. Another edit, made by somebody else since, is a refusal. */
  discardedEdits: z.array(ProposalSchema.pick({ key: true, version: true })),
});

const uniqueKeys = (keys: string[]) => new Set(keys).size === keys.length;

export const UpdateProposalSchema = z.object({
  checkId: z.uuid(),
  key: ModelKeySchema,
  /** The version the user saw. Another one is refused: "Ktoś zmienił tę propozycję". */
  version: z.number().int().min(1),
  /** All slots after the change, in the order shown. The category comes from the models. */
  slots: z
    .array(ProposalSlotSchema.pick({ modelKeys: true }))
    .max(MAX_CATEGORIES - 1)
    .refine((slots) => uniqueKeys(slots.flatMap((slot) => slot.modelKeys))),
});

export const StartPublishSchema = z.object({
  /** `crypto.randomUUID()`, made once per opened confirmation. */
  id: ActionIdSchema,
  checkId: z.uuid(),
  proposals: z
    .array(ProposalSchema.pick({ key: true, version: true }))
    .min(1)
    .refine((proposals) => uniqueKeys(proposals.map(({ key }) => key))),
});

// ---------- Background actions ----------

/** The id of the action is the id of the check. */
export const CheckSettingsSchema = z.object({
  season: SeasonSchema,
  /**
   * The check on the page when this one was started, null when there was none. Its "Ponów" may come days later and must
   * not replace the proposals of a newer check.
   */
  previousCheckId: z.uuid().nullable(),
});

/** The proposals are read fresh in every attempt, so "Ponów" publishes the corrected one. Their keys are item keys. */
export const PublishSettingsSchema = z.object({
  checkId: z.uuid(),
  /**
   * Proposal key → the version in the confirmation. Only the first attempt requires it, so that a change saved in the
   * same moment is not published unseen.
   */
  versions: z.record(ModelKeySchema, z.number().int().min(1)),
  /** Keys of the proposals with automatic bundles to delete: still known when the proposals are gone. */
  withAutomatic: z.array(ModelKeySchema),
  /** A run of the automation: the proposals are in its snapshot and `checkId` is the same id. None: the panel list. */
  runId: z.uuid().optional(),
});

/** The key of an item of `bundle-publish`: one part of one proposal. */
export const partItemKey = (key: string, number: number): string =>
  `${key}-${number}`;

export function parsePartItemKey(itemKey: string): {
  key: string;
  number: number;
} {
  const [, key, number] = /^(m[0-9a-f]{16})-(\d+)$/.exec(itemKey) ?? [];
  if (!key || !number) throw new Error("Invalid item key of a bundle");
  return { key, number: Number(number) };
}

/** The page with the row of one model opened: "Popraw propozycję" and the link of an item. */
export const proposalHref = (key: string): string =>
  `/admin-panel/offers/bundles?model=${key}`;

// ---------- The nightly automation (automat/spec.md, automat/implementation.md §5) ----------

const TimeSchema = z.iso.datetime({ offset: true });

/** The id of the `bundle-publish` action of a run. The same run has one action, however many times it is started. */
const AUTOMATION_ACTION_PREFIX = "auto-";
export const automationActionId = (runId: string): string =>
  `${AUTOMATION_ACTION_PREFIX}${runId}`;
export const isAutomationAction = (actionId: string): boolean =>
  actionId.startsWith(AUTOMATION_ACTION_PREFIX);

/** A preview or a snapshot older than this publishes nothing. */
export const MAX_RUN_AGE_MS = 24 * 60 * 60_000;
export const MAX_SKIPPED_MODELS = 100;

/** Why a model young enough for the automation was left out. One model has one reason, the first that fits. */
export const SkipReasonSchema = z.enum([
  /** A correction waits on the list of the panel. */
  "edited",
  /** Some sizes display our bundle already. */
  "partial",
  /** Fewer than `MIN_CATEGORIES` from the season. */
  "categories",
  /** One of its parts is in another background action. */
  "active",
]);

/** A number that is not known is null, never 0. */
export const AutomationRunSchema = z.object({
  runId: z.uuid(),
  trigger: z.enum(["night", "panel"]),
  startedAt: TimeSchema,
  /** Null: it works. */
  finishedAt: TimeSchema.nullable(),
  season: SeasonSchema,
  /** `partial`: some models got no bundle. `failed`: the whole run, see `error`. */
  status: z.enum(["running", "done", "partial", "failed"]),
  /** Bundles created. */
  created: CountSchema.nullable(),
  /** Automatic bundles of Allegro deleted. */
  removed: CountSchema.nullable(),
  /** Models with a part that was not published. */
  unpublishedModels: CountSchema.nullable(),
  /** Models by the reason. All zeros and nothing created: there were no new models. */
  skipped: z.record(SkipReasonSchema, CountSchema).nullable(),
  /** The first `MAX_SKIPPED_MODELS`, for the window "Modele pominięte". */
  skippedModels: z
    .array(
      z.object({
        key: ModelKeySchema,
        name: z.string(),
        reason: SkipReasonSchema,
      }),
    )
    .max(MAX_SKIPPED_MODELS),
  /** Why the run failed as a whole, a Polish sentence. */
  error: z.string().nullable(),
});

/** Firestore `bundleAutomation/AL1`. Each writer sets only its own fields. No document: switched off, never run. */
export const BundleAutomationSchema = z.object({
  enabled: z.boolean().default(false),
  updatedAt: TimeSchema.nullable().default(null),
  /** The id of the user. */
  updatedBy: z.string().nullable().default(null),
  lastRun: AutomationRunSchema.nullable().default(null),
});

/** What a confirmed run will do. Counted from its snapshot. */
export const AutomationPreviewSchema = z.object({
  runId: z.uuid(),
  /** Bundles to create. */
  bundles: CountSchema.min(1),
  models: CountSchema.min(1),
  /** Automatic bundles to delete, each counted once. */
  removals: CountSchema,
  /** Names of the models outside the run that lose an automatic bundle too. */
  otherModels: z.array(z.string()),
  skipped: CountSchema,
});

/** What the automation does now. Only `checking`, `publishing` and `manual` lock the switch and "Uruchom teraz". */
export const AutomationStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("idle") }),
  /** Reads Allegro or waits in the queue for it. Not an action of F9: the page has to read itself again. */
  z.object({ status: z.literal("checking") }),
  /** Waits for a person. "Uruchom teraz" opens the same confirmation. */
  z.object({ status: z.literal("ready"), preview: AutomationPreviewSchema }),
  /** The preview is too old: a newer publishing or another day. */
  z.object({ status: z.literal("expired") }),
  /** Bundles finished and all of the action. */
  z.object({
    status: z.literal("publishing"),
    finished: CountSchema,
    total: CountSchema,
  }),
  /** Work of the panel that excludes a run. */
  z.object({
    status: z.literal("manual"),
    work: z.enum(["publish", "check"]),
  }),
]);

/** One model with unresolved items of F9 in the actions of the automation. */
export const AutomationIssueSchema = z.object({
  key: ModelKeySchema,
  name: z.string(),
  /** When it failed last. */
  failedAt: TimeSchema,
  /** The run of the newest failure: the title tells those of the last run from the older ones. */
  runId: z.uuid(),
  /**
   * `failed`: no bundle was created. `unconfirmed`: Allegro did not say whether it was. `warning`: it was created but
   * some sizes do not display it.
   */
  kind: z.enum(["failed", "unconfirmed", "warning"]),
  /** Polish sentences, each once. */
  reasons: z.array(z.string()).min(1),
  /**
   * What the automation does about it, counted now and not saved: tries at the next night, or not any more because the
   * model is too old for that night or the automation is off. `by_hand`: some sizes have our bundle, so every night
   * leaves the model out. `warning`: its button is in the background actions.
   */
  next: z.enum(["night", "too_old", "off", "by_hand", "warning"]),
  /** "Otwórz w Allegro" of an offer of the model. Null when not known. */
  href: z.url().nullable(),
});

/** Null: that part could not be read. The page then says so and never shows "nothing". */
export const BundleAutomationViewSchema = z.object({
  /** By the calendar in Warsaw. */
  season: SeasonSchema,
  /** The day of the next 4:00. */
  nextNight: z.enum(["today", "tomorrow"]),
  settings: BundleAutomationSchema.pick({
    enabled: true,
    lastRun: true,
  }).nullable(),
  state: AutomationStateSchema.nullable(),
  /** The newest failure first. */
  issues: z.array(AutomationIssueSchema).nullable(),
});

export const SetBundleAutomationSchema = z.object({ enabled: z.boolean() });
export const AutomationRunInputSchema = z.object({ runId: z.uuid() });

export type SkipReason = z.infer<typeof SkipReasonSchema>;
export type AutomationRun = z.infer<typeof AutomationRunSchema>;
export type BundleAutomation = z.infer<typeof BundleAutomationSchema>;
export type AutomationPreview = z.infer<typeof AutomationPreviewSchema>;
export type AutomationState = z.infer<typeof AutomationStateSchema>;
export type AutomationIssue = z.infer<typeof AutomationIssueSchema>;
export type BundleAutomationView = z.infer<typeof BundleAutomationViewSchema>;
export type SetBundleAutomationInput = z.output<
  typeof SetBundleAutomationSchema
>;
export type AutomationRunInput = z.output<typeof AutomationRunInputSchema>;

export type BundleCategory = z.infer<typeof BundleCategorySchema>;
export type BundleModel = z.infer<typeof BundleModelSchema>;
export type Candidate = z.infer<typeof CandidateSchema>;
export type ProposalSlot = z.infer<typeof ProposalSlotSchema>;
export type ProposalPart = z.infer<typeof ProposalPartSchema>;
export type AutomaticBundle = z.infer<typeof AutomaticBundleSchema>;
export type Proposal = z.infer<typeof ProposalSchema>;
export type BrokenBundle = z.infer<typeof BrokenBundleSchema>;
export type CheckSummary = z.infer<typeof CheckSummarySchema>;
export type BundlesView = z.infer<typeof BundlesViewSchema>;
export type StartCheckInput = z.output<typeof StartCheckSchema>;
export type UpdateProposalInput = z.output<typeof UpdateProposalSchema>;
export type StartPublishInput = z.output<typeof StartPublishSchema>;
