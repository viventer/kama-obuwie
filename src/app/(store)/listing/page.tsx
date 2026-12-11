import { Suspense } from "react";
import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { CategoryWithId } from "@/modules/catalog/schemas";
import { getProductsListingData } from "@/modules/catalog/server/products";
import { orderByProductAvailability } from "@/modules/offers/availability";
import CatalogListingView from "@/modules/storefront/components/listing/CatalogListingView";
import ListingSearchView from "@/modules/storefront/components/listing/ListingSearchView";
import { isShoeRootCategory } from "@/modules/storefront/search/types";
import { getDocumentsFromAdminDB } from "@/server/firestore";

export const revalidate = 86400; // 24h (ISR) — catalog shell; `?q=` loads client-side

export default async function ListingSearchPage() {
  const categories =
    (await getDocumentsFromAdminDB<CategoryWithId>("categories")) ?? [];
  const shoeCategories = categories.filter((c) =>
    isShoeRootCategory(c.rootCategory),
  );
  const categoryLabels = Object.fromEntries(
    shoeCategories.map((c) => [c.id, c.name]),
  );
  const popularCategories = shoeCategories.map((c) => ({
    id: c.id,
    label: getCategoryDisplayName(c),
  }));

  const shoeCategoryIds = shoeCategories.map((c) => c.id);
  const byCategory = await getProductsListingData(shoeCategoryIds);
  const catalogProducts = Object.values(byCategory)
    .flat()
    .filter((p) => p.isActive)
    .sort((a, b) => orderByProductAvailability(a, b));

  return (
    <Suspense
      fallback={
        <CatalogListingView
          products={catalogProducts}
          categoryLabels={categoryLabels}
          popularCategories={popularCategories}
        />
      }
    >
      <ListingSearchView
        catalogProducts={catalogProducts}
        categoryLabels={categoryLabels}
        popularCategories={popularCategories}
      />
    </Suspense>
  );
}
