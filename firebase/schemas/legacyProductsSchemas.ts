import { z } from "zod";

import {
  ColorVariantSchema,
  ProductParametersSchema,
  RootCategoryValues,
} from "./productsSchemas";
import { AllegroOfferDescriptionSchema } from "./offersSchemas";

export const LegacyProductSchema = z.object({
  id: z.string().optional(),
  signature: z.string().min(1).optional(),

  rootCategory: z.enum(RootCategoryValues).optional(),

  sizingTableId: z.string().optional(),

  manufacturerCode: z.string().optional(),
  brand: z.string().optional(),
  colorVariantName: z.string().optional(),

  // Zod 3 never applied `.default()` under `.optional()`; Zod 4 would, so the defaults are dropped.
  colorVariants: z.array(ColorVariantSchema).optional(),
  parameters: ProductParametersSchema.optional(),

  // ID dokumentu z kolekcji `categories`
  categoryId: z.string().optional(),

  // Zdjęcia do sklepu: { [colorVariantName]: [url1, url2, ...] }
  imagesUrls: z.record(z.string(), z.array(z.string().url())).optional(),

  // Kopia opisu Allegro (z allegroOffer.description)
  allegroDescription: AllegroOfferDescriptionSchema.optional(),

  // Nazwa producenta odpowiedzialnego (taka sama dla AL1 i AL2)
  responsibleProducer: z.string().min(1).optional(),

  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type LegacyProduct = z.infer<typeof LegacyProductSchema>;
export type LegacyProductWithId = LegacyProduct & { id: string };
