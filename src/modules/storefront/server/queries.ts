import "server-only";

import {
  bestsellersSectionCategories,
  homeSliderBanners,
} from "@/lib/constants";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import type { CategoryWithId, ProductWithId } from "@/modules/catalog/schemas";
import { getProductsListingData } from "@/modules/catalog/server/products";
import { orderByProductAvailability } from "@/modules/offers/availability";
import type { OfferWithId } from "@/modules/offers/schemas";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import {
  type BestsellersRootCategory,
  getBestsellersData,
} from "../bestsellers";
import type { ProductSeriesCategory } from "../components/home/product-series/ProductSeriesSection";
import { isShoeRootCategory } from "../search/types";

export { getStoreProductPageData } from "./productPage";
export { searchProducts } from "./searchProducts";

/** Every category, for `generateStaticParams` and the listing shell. */
async function readCategories(): Promise<CategoryWithId[]> {
  return (await getDocumentsFromAdminDB<CategoryWithId>("categories")) ?? [];
}

export async function listCategoryIds(): Promise<string[]> {
  return (await readCategories())
    .filter((category) => Boolean(category.id))
    .map((category) => category.id);
}

/** Ids of the product pages built at build time: products with offers and legacy offers. */
export async function listProductPageIds(): Promise<string[]> {
  const productsWithOffers =
    (await getDocumentsFromAdminDB<ProductWithId>("products", (ref) =>
      ref.where("offersIds", "!=", null),
    )) ?? [];

  const legacyOffers =
    (await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
      ref.where("legacyProductId", ">", ""),
    )) ?? [];

  return [...productsWithOffers, ...legacyOffers]
    .filter((entity) => Boolean(entity.id))
    .map((entity) => entity.id);
}

/** Categories of the main menu, grouped by root category. */
export async function getCategoriesByRoot(): Promise<
  Record<string, CategoryWithId[]>
> {
  const categories = await readCategories();
  categories.sort((a, b) => a.name.localeCompare(b.name));

  const categoriesByRoot: Record<string, CategoryWithId[]> = {};
  for (const category of categories) {
    categoriesByRoot[category.rootCategory] = [
      ...(categoriesByRoot[category.rootCategory] ?? []),
      category,
    ];
  }
  return categoriesByRoot;
}

export async function getHomePageData() {
  const categories = await readCategories();

  const products = await getProductsListingData(
    categories.map((category) => category.id),
    8,
  );

  const productSeriesCategories: ProductSeriesCategory[] = Object.entries(
    products,
  ).map(([categoryId, categoryProducts]) => {
    const category = categories.find(
      (candidate) => candidate.id === categoryId,
    );
    const sortedProducts = categoryProducts.sort((a, b) =>
      orderByProductAvailability(a, b),
    );

    return {
      name: category!.name,
      rootCategory: category!.rootCategory as BestsellersRootCategory,
      id: category!.id,
      thumbnailUrl: sortedProducts[0].thumbnailUrl,
    };
  });

  const banners = homeSliderBanners.map((banner) => {
    const category = categories.find(
      (candidate) =>
        candidate.name === banner.destination.categoryName &&
        candidate.rootCategory === banner.destination.rootCategory,
    );

    return {
      ...banner,
      destination: { ...banner.destination, categoryId: category?.id },
    };
  });

  const bestsellers = getBestsellersData(
    products,
    bestsellersSectionCategories.map((bestsellerCategory) => ({
      ...bestsellerCategory,
      id: categories.find(
        (candidate) =>
          candidate.name === bestsellerCategory.name &&
          candidate.rootCategory === bestsellerCategory.rootCategory,
      )?.id,
    })),
  );

  return { banners, productSeriesCategories, bestsellers };
}

/** The `/listing` shell: every active shoe of the shop and the labels of its categories. */
export async function getListingPageData() {
  const shoeCategories = (await readCategories()).filter((category) =>
    isShoeRootCategory(category.rootCategory),
  );

  const byCategory = await getProductsListingData(
    shoeCategories.map((category) => category.id),
  );

  return {
    categoryLabels: Object.fromEntries(
      shoeCategories.map((category) => [category.id, category.name]),
    ),
    popularCategories: shoeCategories.map((category) => ({
      id: category.id,
      label: getCategoryDisplayName(category),
    })),
    catalogProducts: Object.values(byCategory)
      .flat()
      .filter((product) => product.isActive)
      .sort((a, b) => orderByProductAvailability(a, b)),
  };
}

/** `/listing/[categoryId]`. `null` when the category does not exist. */
export async function getCategoryListingData(categoryId: string) {
  const { data: category } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    categoryId,
  );
  if (!category) return null;

  const productsInCategory =
    (await getProductsListingData([categoryId]))[categoryId] ?? [];

  return {
    category,
    isEmpty: productsInCategory.length === 0,
    products: productsInCategory
      .filter((product) => product.isActive)
      .sort((a, b) => orderByProductAvailability(a, b)),
  };
}
