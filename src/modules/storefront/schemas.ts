import { z } from "zod";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import {
  type CategoryWithId,
  type ColorVariant,
  type ProductParameters,
  type ProductWithId,
  SHOE_ROOT_CATEGORIES,
  type ShoeRootCategory,
  type SizingTableWithId,
} from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import type { RankedSearchHit } from "./search/ranking";

export type StoreProductDataForStore = {
  id: string;
  brand?: string;
  manufacturerCode: string;
  colorVariants: ColorVariant[];
  parameters: ProductParameters;
  description?:
    | ProductWithId["description"]
    | LegacyProductWithId["allegroDescription"];
  connectedOffers?: connectedOfferData[];
};

export type connectedOfferData = {
  offerId: string;
  thumbnail: string;
  colorVariantName: string;
};

export type StoreProductPageData = {
  imagesUrls: Record<string, string[]>;
  aiCoCreatedImageUrls: Record<string, string[]>;
  category: CategoryWithId;
  offersData: Record<string, OfferWithId>;
  sizingTable?: SizingTableWithId;
  productData: StoreProductDataForStore;
  choosingSizeImageUrl?: string;
  connectedOffers?: connectedOfferData[];
};

export const SearchProductsInputSchema = z.object({
  query: z.string().trim().min(1).max(200),
  rootCategory: z.enum(SHOE_ROOT_CATEGORIES).optional(),
  limit: z.number().int().positive().max(500).optional(),
  /** Top `limit` hits per shoe root, so overlay gender toggles need no refetch. */
  groupByRoot: z.boolean().optional(),
});

export type SearchHitsByRoot = Record<ShoeRootCategory, RankedSearchHit[]>;

export type SearchProductsResult = {
  results: RankedSearchHit[];
  query: string;
  expandedQuery: string;
  byRootCategory?: SearchHitsByRoot;
};
