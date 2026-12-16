import { z } from "zod";
import { SalesChannelSchema } from "@/lib/other-schemas";

export type DescriptionVariable =
  | "rozmiar"
  | "kolor"
  | "marka"
  | "kod producenta"
  | "rozmiarówka"
  | "długość wkładki"
  | "tytuł oferty";

export const DescriptionVariables: DescriptionVariable[] = [
  "rozmiar",
  "kolor",
  "marka",
  "kod producenta",
  "rozmiarówka",
  "długość wkładki",
  "tytuł oferty",
];

export type ProductType = "obuwie" | "akcesoria";

/** The root categories of shoes, in the order the shop shows them. */
export const SHOE_ROOT_CATEGORIES = [
  "obuwie męskie",
  "obuwie damskie",
  "obuwie dziecięce",
] as const;

export type ShoeRootCategory = (typeof SHOE_ROOT_CATEGORIES)[number];

export const SHOE_ROOT_LABELS: Record<ShoeRootCategory, string> = {
  "obuwie męskie": "Męskie",
  "obuwie damskie": "Damskie",
  "obuwie dziecięce": "Dziecięce",
};

export const isShoeRootCategory = (
  root: string | undefined,
): root is ShoeRootCategory =>
  !!root && (SHOE_ROOT_CATEGORIES as readonly string[]).includes(root);

export const RootCategoryValues = [
  ...SHOE_ROOT_CATEGORIES,
  "akcesoria",
  "akcesoria dziecięce",
] as const;

export type RootCategory = (typeof RootCategoryValues)[number];

export const ProductCreationStages = [
  "new",
  "photos",
  "photosEdit",
  "parameters",
  "description",
  "postOffer",
  "done",
] as const;

export const sizingAccuracyValues = [
  "zaniżona",
  "normalna",
  "zawyżona",
] as const;

export type sizingAccuracyType = "zaniżona" | "normalna" | "zawyżona";

export const SizingTableSchema = z.object({
  id: z.string().optional(),
  name: z.string().max(32),
  insoleLengths: z.array(
    z.object({
      size: z.string(),
      insoleLength: z.number(),
    }),
  ),
  sizingAccuracy: z
    .enum(["zaniżona", "normalna", "zawyżona"])
    .default("normalna"),
  allegroId: z.string().optional(),
});

/** In the order of the year, as the panel shows them. */
export const SEASONS = ["wiosna", "lato", "jesień", "zima"] as const;
export const SeasonSchema = z.enum(SEASONS);
export type Season = z.infer<typeof SeasonSchema>;

export const CategorySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(3).max(32),
  rootCategory: z.enum(RootCategoryValues),
  allegroCategoryId: z.string(),
  variantParameters: z.array(z.string()).default([]),
  /** When its shoes go to Allegro bundles (F6). None and an empty list mean never. Only `saveCategorySeasons` writes it. */
  seasons: z.array(SeasonSchema).optional(),
});

export const CategorySchemaWithAllegroCategoryName = CategorySchema.extend({
  allegroCategoryName: z.string(),
});

export const DescriptionElementSchema = z.object({
  content: z.string().optional(),
  image: z.string().optional(),
});

export const DescriptionRowSchema = z.object({
  elementsTypes: z.array(z.enum(["text", "image"])),
  elements: z.array(DescriptionElementSchema).nonempty({
    message: "DescriptionRow musi zawierać co najmniej jeden element",
  }),
});

export const DescriptionSchema = z.array(DescriptionRowSchema);

export const ColorVariantSchema = z.object({
  color: z.string().min(3).max(32),
  additionalColor: z.string().optional(),
  shade: z.string().optional(),
});

export const ProductCreationStageSchema = z.enum(ProductCreationStages);

export const RawPhotoSchema = z.object({
  colorVariantName: z.string().optional(),
  filePath: z.string(),
});

export const EditedPhotoSchema = RawPhotoSchema.extend({
  isAiCoCreated: z.boolean().optional(),
});

export const EditedPhotoWithUrlSchema = EditedPhotoSchema.extend({
  url: z.string(),
});

export const ParamValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.array(z.number()),
]);

export const ProductParametersSchema = z.object({
  required: z.record(z.string(), ParamValueSchema).default({}),
  optional: z.record(z.string(), ParamValueSchema).default({}),
});

export type ProductParameters = z.infer<typeof ProductParametersSchema>;

export const rangeSizeSchema = z.object({
  from: z.number(),
  to: z.number(),
});

export type RangeSize = z.infer<typeof rangeSizeSchema>;

export const OffersIdsSchema = z.record(z.string(), z.string());

export type OffersIds = z.infer<typeof OffersIdsSchema>;

export const ProductSchema = z.object({
  id: z.string().optional(),
  brand: z.string().max(32).optional(),
  manufacturerCode: z.string().max(32),
  productType: z.enum(["obuwie", "akcesoria"]),
  samplePhoto: z.string().optional(),
  // No `.default()`: it would add the field to every product that is saved without it.
  rawPhotos: z.array(RawPhotoSchema).optional(),
  editedPhotos: z.array(EditedPhotoSchema).optional(),
  colorVariants: z.array(ColorVariantSchema).optional(),
  warrantyPeriod: z.number().max(240).optional(),
  // `prefault` parses the fallback, so its own defaults apply. `default({})` would skip them.
  parameters: ProductParametersSchema.prefault({}),
  matchingCategoriesIds: z.array(z.string()).optional(),
  rangeSizes: z.array(rangeSizeSchema).optional(),
  suggestedPrice: z.number().min(0),
  description: DescriptionSchema.optional(),
  purchasePrice: z.number().min(0),
  features: z.array(z.string()).optional(),
  otherInfo: z.string().max(128).optional(),
  rootCategory: z.enum(RootCategoryValues).optional(),
  creationStage: ProductCreationStageSchema,
  categoryId: z.string().optional(),
  sizingTableId: z.string().optional(),
  accessoriesGroupId: z.string().optional(),
  brandInfoId: z.string().optional(),
  offersIds: OffersIdsSchema.optional(),
  responsibleProducer: z
    .partialRecord(SalesChannelSchema, z.string())
    .optional(),
  SKU: z.record(z.string(), z.string()).optional(), // {"red": "AF12"}
});

// `.partial()` keeps the defaults, so a partial payload would gain fields. The partial schemas below make these keys
// plain optionals.
export const ProductPartialSchema = ProductSchema.partial().extend({
  parameters: ProductParametersSchema.optional(),
});

export const AllegroSizingTableSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  template: z.object({
    id: z.string(),
  }),
  headers: z.array(
    z.object({
      name: z.string(),
    }),
  ),
  values: z.array(
    z.object({
      cells: z.array(z.string()), // np. ["46", "29.5"]
    }),
  ),
});

export type SizingTable = z.infer<typeof SizingTableSchema>;
export type Category = z.infer<typeof CategorySchema>;
export type Product = z.infer<typeof ProductSchema>;

export type SizingTableWithId = Omit<SizingTable, "id"> & { id: string };
export type CategoryWithId = Omit<Category, "id"> & { id: string };
export type ProductWithId = Omit<Product, "id"> & { id: string };
export type CategoryWithAllegroCategoryName = Omit<
  z.infer<typeof CategorySchemaWithAllegroCategoryName>,
  "id"
> & {
  id: string;
};

export type DescriptionElement = z.infer<typeof DescriptionElementSchema>;
export type DescriptionRow = z.infer<typeof DescriptionRowSchema>;
export type Description = z.infer<typeof DescriptionSchema>;

export type ColorVariant = z.infer<typeof ColorVariantSchema>;

export type ProductCreationStage = z.infer<typeof ProductCreationStageSchema>;

export type RawPhoto = z.infer<typeof RawPhotoSchema>;
export type EditedPhoto = z.infer<typeof EditedPhotoSchema>;
export type EditedPhotoWithUrl = z.infer<typeof EditedPhotoWithUrlSchema>;

export type AllegroSizingTable = z.infer<typeof AllegroSizingTableSchema>;

export const SizingTableUpdateDataSchema = SizingTableSchema.partial()
  .extend({
    sizingAccuracy: SizingTableSchema.shape.sizingAccuracy
      .removeDefault()
      .optional(),
  })
  .strict();

/** Without `seasons`: a form opened earlier must not bring old seasons back. */
export const CategoryUpdateDataSchema = CategorySchema.omit({ seasons: true })
  .partial()
  .extend({
    variantParameters: CategorySchema.shape.variantParameters
      .removeDefault()
      .optional(),
  })
  .strict();

/** Category id → its seasons. The page sends only the categories that were changed. */
export const CategorySeasonsSchema = z.record(
  z.string().min(1),
  z.array(SeasonSchema),
);

export type AllegroColorWithShades = {
  color: string;
  shades: string[];
};

/** The color dictionaries of the Allegro shoe parameters. */
export type AllegroShoeColors = {
  colors: string[];
  additionalColors: string[];
  colorsWithShades: AllegroColorWithShades[];
};

export type ListingFilterAttributes = {
  /** Base color from colorVariant.color (not shade/additional) */
  color?: string;
  externalMaterial?: string[];
  fastening?: string[];
};

export type ProductListingData = {
  thumbnailUrl: string;
  isThumbnailAiCoCreated?: boolean;
  price: string;
  lowestPrice30d?: string;
  discountPercent?: number;
  id: string;
  brand: string | undefined;
  colorVariantName: string;
  isActive: boolean;
  availability: Record<string, number>; // key: size, value: availability value
  filters?: ListingFilterAttributes;
  categoryId?: string;
  rootCategory?: RootCategory;
};

type DictionaryValue = {
  id: string;
  value: string;
  dependsOnValueIds: string[];
};

type Restrictions = {
  multipleChoices: boolean;
};

export type AllegroProductParameter = {
  id: string;
  name: string;
  type: "dictionary" | "float" | "integer" | "string" | "boolean";
  required: boolean;
  requiredIf: null;
  displayedIf: null;
  dictionary?: DictionaryValue[];
  restrictions?: Restrictions;
  unit: string | null;
};

export type AllegroProductParametersResponse = {
  [key: string]: AllegroProductParameter;
};

export const AllegroDescriptionItemSchema = z.object({
  type: z.enum(["TEXT", "IMAGE"]),
  content: z.string().optional(),
  url: z.url().optional(),
});

export const AllegroDescriptionSectionSchema = z.object({
  items: z.array(AllegroDescriptionItemSchema).min(1),
});

export const AllegroOfferDescriptionSchema = z.object({
  sections: z.array(AllegroDescriptionSectionSchema).min(1),
});

export const AllegroOfferParametersSchema = z.array(
  z.object({
    name: z.string(),
    values: z.array(ParamValueSchema),
    valuesIds: z.array(z.string()).optional(),
  }),
);

export type AllegroDescriptionSection = z.infer<
  typeof AllegroDescriptionSectionSchema
>;
export type AllegroOfferDescription = z.infer<
  typeof AllegroOfferDescriptionSchema
>;
export type AllegroOfferParameters = z.infer<
  typeof AllegroOfferParametersSchema
>;
