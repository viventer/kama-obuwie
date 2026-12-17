import { z } from "zod";
import {
  DescriptionRowSchema,
  ProductParametersSchema,
} from "@/modules/catalog/schemas";

/**
 * Work in progress on new shoe models (F1, spec §9). The shop, the search and the synchronisations never read these
 * collections; `products` and `offers` are made when the model is published.
 *
 * An empty field is `null` or absent, and 0 is a zero that somebody typed. Firestore refuses `undefined` and an array
 * directly in an array. Map keys may hold a dot or a hyphen (sizes "36.5", "36-37"), so a whole map is written, never
 * a path built from its key.
 */

/** Drafts, colors, photos and sections. AI proposals use these ids in their keys. An id never changes, also on undo. */
export const DraftIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(64);

const isoDate = z.string();

/**
 * The `saveId` of the write that gave the document its revision, see `saveVerdict`. A write that is not a save of this
 * document removes it or puts an id of its own here.
 */
const lastSaveId = z.uuid().optional();

/** The stages that a person ends with "Gotowe", in order. */
export const DRAFT_STAGES = [
  "photos",
  "basics",
  "parameters",
  "titles",
  "description",
] as const;
export const DraftStageSchema = z.enum(DRAFT_STAGES);
export type DraftStage = z.infer<typeof DraftStageSchema>;

/** The stages of the card. "publish" has no "Gotowe": its button publishes the model. */
export const CARD_STAGES = [...DRAFT_STAGES, "publish"] as const;
export type CardStage = (typeof CARD_STAGES)[number];

// ---------- Photos: draftPhotos/{id} ----------

export const PhotoVersionSchema = z.object({
  id: DraftIdSchema,
  /** In Storage, under `drafts/{photoId}/versions/`. */
  path: z.string(),
  /** cutout: without background (F1b). replaced: "Podmień plikiem". ai: made by AI, here or outside the panel. */
  kind: z.enum(["cutout", "replaced", "ai"]),
});
export type PhotoVersion = z.infer<typeof PhotoVersionSchema>;

/** The only two kinds: a thumbnail goes to the first place of the color, a photo in use to the last one. */
export const AiPhotoSchema = z.object({
  kind: z.enum(["thumb", "use"]),
  format: z.enum(["square", "portrait"]),
});
export type AiPhoto = z.infer<typeof AiPhotoSchema>;

/**
 * One photo. The import, the card, F1b and F5 write it, each on its own, so it is not part of the draft. The document
 * stays until its import or draft goes, because removing a photo can be undone: `isPhotoInUse` says whether it counts.
 */
export const DraftPhotoSchema = z.object({
  /** The import it was uploaded in. Absent for a photo added in the card. */
  importId: DraftIdSchema.optional(),
  /** The draft it belongs to. Absent until its model is approved. */
  draftId: DraftIdSchema.optional(),
  fileName: z.string(),
  /** EXIF time of the shot, else the modification time of the file. */
  takenAt: isoDate,
  /** Absent for an AI photo. */
  rawPath: z.string().optional(),
  /** JPEG, the longer side 1024 px (F2 reads it). */
  thumbPath: z.string(),
  versions: z.array(PhotoVersionSchema),
  /** The version used in the card and in the offer. Absent: the raw file. */
  versionId: DraftIdSchema.optional(),
  /** uploading: the files are not confirmed yet. processing: the background is being removed. */
  state: z.enum(["uploading", "processing", "ready", "failed"]),
  /** Why it failed, in Polish. */
  failure: z.string().optional(),
  /** Present only for an AI photo. Its offer image gets `isAiCoCreated`. */
  ai: AiPhotoSchema.optional(),
  /** Set by every write, also by F1b and F5: an open card shows the newer of two views of a photo. */
  updatedAt: isoDate,
});
export type DraftPhoto = z.infer<typeof DraftPhotoSchema>;
export type DraftPhotoWithId = DraftPhoto & { id: string };

// ---------- Import: photoImports/{id} ----------

const brand = z.string().max(32);
const manufacturerCode = z.string().max(32);

/** Values of the Allegro dictionaries. "" until somebody chooses. */
const colorFields = {
  color: z.string(),
  shade: z.string().optional(),
  additionalColor: z.string().optional(),
};

export const ImportGroupSchema = z.object({
  id: DraftIdSchema,
  ...colorFields,
  photoIds: z.array(DraftIdSchema),
});
export type ImportGroup = z.infer<typeof ImportGroupSchema>;

/**
 * One model of the import: its groups are its colors. Brand and code are typed in the card now; only old, unfinished
 * imports have them, and `approveImport` copies them into the draft.
 */
export const ImportCardSchema = z.object({
  id: DraftIdSchema,
  brand: brand.optional(),
  manufacturerCode: manufacturerCode.optional(),
  groups: z.array(ImportGroupSchema),
});
export type ImportCard = z.infer<typeof ImportCardSchema>;

export const PhotoImportSchema = z.object({
  /** Grows with every save. A save made on an older one is refused. */
  revision: z.number().int(),
  lastSaveId,
  cards: z.array(ImportCardSchema),
  createdAt: isoDate,
  /** The users document id, like `updatedBy`. */
  createdBy: z.string(),
  updatedAt: isoDate,
  updatedBy: z.string(),
});
export type PhotoImport = z.infer<typeof PhotoImportSchema>;
export type PhotoImportWithId = PhotoImport & { id: string };

// ---------- Draft of a model: productDrafts/{id} ----------

/** Pairs by size of the sizing table. Null or a missing size: not filled in. */
export const DraftStockSchema = z.record(
  z.string().min(1),
  z.number().int().min(0).nullable(),
);
export type DraftStock = z.infer<typeof DraftStockSchema>;

export const DraftColorSchema = z.object({
  id: DraftIdSchema,
  ...colorFields,
  /** The order is the numbers of the photos in the description. The first one is the thumbnail. */
  photoIds: z.array(DraftIdSchema),
  title: z.string(),
  /** Only after somebody changed it. Absent: the same as `title`. */
  merchantTitle: z.string().optional(),
  /** Used only with `basics.stockPerColor`. */
  stock: DraftStockSchema.optional(),
});
export type DraftColor = z.infer<typeof DraftColorSchema>;

export const DraftBasicsSchema = z.object({
  purchasePrice: z.number().min(0).nullable(),
  suggestedPrice: z.number().min(0).nullable(),
  sizingTableId: z.string().optional(),
  stockPerColor: z.boolean(),
  /** The stock of every color, unless `stockPerColor`. */
  stock: DraftStockSchema,
});
export type DraftBasics = z.infer<typeof DraftBasicsSchema>;

/** The ready instructions for AI (F4). A section without one has an instruction of its own. */
export const PROMPT_IDS = ["sales", "specification", "advantages"] as const;

/** Allegro refuses two texts next to each other. */
export const SECTION_LAYOUTS = [
  "image.text",
  "text.image",
  "image.image",
  "image",
  "text",
] as const;

export const DraftSectionSchema = z.object({
  id: DraftIdSchema,
  /** title: the title of each color. size: the fixed guide with the sizing table. Nobody edits these two. */
  kind: z.enum(["title", "text", "size"]),
  /** Goes to `products.description` as it is. */
  row: DescriptionRowSchema,
  promptId: z.enum(PROMPT_IDS).optional(),
  /**
   * Brand and code of the model whose specification came in this text, mixed with other sentences, by an import of a
   * description. The card warns about it until the text changes or somebody clicks "Sprawdzone".
   */
  foreignSpecificationOf: z.string().optional(),
});
export type DraftSection = z.infer<typeof DraftSectionSchema>;

/**
 * What the stage Opis saves: rows Allegro takes and exactly one size guide. Only here, because a description inherited
 * from a published model is kept as it is, and an old one has no guide, two of them or another layout.
 */
export const StageDescriptionSchema = z
  .array(
    DraftSectionSchema.extend({
      row: DescriptionRowSchema.refine(
        ({ elements, elementsTypes }) =>
          elements.length === elementsTypes.length &&
          SECTION_LAYOUTS.some((layout) => layout === elementsTypes.join(".")),
      ),
    }),
  )
  .refine(
    (sections) => sections.filter(({ kind }) => kind === "size").length === 1,
  );

const price = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .nullable();

export const DraftOfferSettingsSchema = z.object({
  prices: z.object({
    /** Absent: the purchase price × 2.73, until somebody changes it. Null: somebody cleared it. See `draftPrices`. */
    AL1: price.optional(),
    DTC: price.optional(),
  }),
  /** Ids from Allegro, for AL1. */
  shippingRateId: z.string().optional(),
  returnPolicyId: z.string().optional(),
  impliedWarrantyId: z.string().optional(),
  warrantyId: z.string().optional(),
  /** Changed in the stage Tytuł. */
  addToMerchantCenter: z.boolean(),
});
export type DraftOfferSettings = z.infer<typeof DraftOfferSettingsSchema>;

/** Ids given before the first attempt, so a repeated "Wystaw" makes the same documents (K35). */
export const DraftPublicationSchema = z.object({
  productId: z.string(),
  actionId: z.string(),
  /** By color id. */
  offers: z.record(
    z.string(),
    z.object({ offerId: z.string(), SKU: z.string() }),
  ),
});
export type DraftPublication = z.infer<typeof DraftPublicationSchema>;

/** An answer to a question of AI before writing (F4 §3). `answer` null: "nie wiem", so AI does not use the feature. */
export const AnsweredFactSchema = z.object({
  topic: z.string().trim().min(1).max(60),
  answer: z.string().trim().max(300).nullable(),
});
export type AnsweredFact = z.infer<typeof AnsweredFactSchema>;
export const MAX_ANSWERED_FACTS = 20;
export const AnsweredFactsSchema = z
  .array(AnsweredFactSchema)
  .max(MAX_ANSWERED_FACTS);

export const DescriptionBasisSchema = ProductParametersSchema.extend({
  /** Somebody has clicked "Gotowe" in Opis. Until then a parameter that was empty here does not count as changed. */
  confirmed: z.boolean(),
});
export type DescriptionBasis = z.infer<typeof DescriptionBasisSchema>;

export const ProductDraftSchema = z.object({
  /** Starts at 1 and grows with every write. A save made on an older one is refused. */
  revision: z.number().int(),
  lastSaveId,
  /** "" for a model without a brand. */
  brand,
  /** "" until somebody types it. "Gotowe" in Dane podstawowe needs it. */
  manufacturerCode,
  /** `modelKey(brand, manufacturerCode)`, "" until the code is filled in. */
  modelKey: z.string(),
  /**
   * The key for which a person clicked "To osobny model". It counts only while it equals `modelKey`, so a change of the
   * brand or the code ends it.
   */
  separateModelKey: z.string().optional(),
  /** Product id. The draft holds only new colors of a published model and inherits the rest from it. */
  addsColorTo: z.string().optional(),
  /** Draft id. A color put aside from that draft: waits until it is published, then gets `addsColorTo` instead. */
  waitsForDraft: DraftIdSchema.optional(),
  colors: z.array(DraftColorSchema),
  basics: DraftBasicsSchema,
  categoryId: z.string().optional(),
  parameters: ProductParametersSchema,
  responsibleProducer: z.string().optional(),
  features: z.array(z.string()),
  otherInfo: z.string().max(128).optional(),
  description: z.array(DraftSectionSchema),
  /** "Ustalenia do opisu" (F4). Absent in drafts made before them: read as none. Only the texts of AI use them. */
  descriptionFacts: AnsweredFactsSchema.optional(),
  /** The parameters the description was written from. The server saves them, see `transitions.ts`. */
  descriptionBasis: DescriptionBasisSchema.optional(),
  offerSettings: DraftOfferSettingsSchema,
  doneStages: z.array(DraftStageSchema),
  /** Ids of colors that joined the draft, by the stage where nobody has checked them yet. "Gotowe" clears the stage. */
  colorsToCheck: z.partialRecord(DraftStageSchema, z.array(DraftIdSchema)),
  publication: DraftPublicationSchema.optional(),
  updatedAt: isoDate,
  updatedBy: z.string(),
});
export type ProductDraft = z.infer<typeof ProductDraftSchema>;
export type ProductDraftWithId = ProductDraft & { id: string };

// ---------- What one stage saves ----------

/**
 * Always the whole stage, so an absent optional field means that it was cleared. `colors` lists every color of the
 * draft, and the server refuses another set of ids.
 */
export const StageDataSchemas = {
  photos: z.object({
    colors: z.array(DraftColorSchema.pick({ id: true, photoIds: true })),
  }),
  basics: z.object({
    basics: DraftBasicsSchema,
    colors: z.array(DraftColorSchema.pick({ id: true, stock: true })),
    brand: z.string().trim().max(32),
    manufacturerCode: z.string().trim().max(32),
    separateModelKey: z.string().optional(),
    /**
     * Not saved. True while the switch "Bez marki" is on: the brand stays "", and the server gives an empty responsible
     * producer the default one (`DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME`).
     */
    noBrand: z.boolean().optional(),
  }),
  parameters: ProductDraftSchema.pick({
    categoryId: true,
    parameters: true,
    responsibleProducer: true,
    features: true,
    otherInfo: true,
  }),
  titles: z.object({
    colors: z.array(
      z.object({
        id: DraftIdSchema,
        // The limits count the title without the spaces around it, so it is saved without them.
        title: z.string().trim(),
        merchantTitle: z.string().trim().optional(),
      }),
    ),
    addToMerchantCenter: z.boolean(),
  }),
  /** Absent `descriptionFacts` keeps the saved ones: clearing them sends an empty list. */
  description: z.object({
    description: StageDescriptionSchema,
    descriptionFacts: AnsweredFactsSchema.optional(),
  }),
  publish: DraftOfferSettingsSchema.omit({ addToMerchantCenter: true }),
} as const satisfies Record<CardStage, z.ZodType>;

export type StageData<S extends CardStage> = z.infer<
  (typeof StageDataSchemas)[S]
>;

const change = <S extends CardStage>(stage: S) =>
  z.object({ stage: z.literal(stage), data: StageDataSchemas[stage] });

export const StageChangeSchema = z.discriminatedUnion("stage", [
  change("photos"),
  change("basics"),
  change("parameters"),
  change("titles"),
  change("description"),
  change("publish"),
]);
export type StageChange = z.infer<typeof StageChangeSchema>;
