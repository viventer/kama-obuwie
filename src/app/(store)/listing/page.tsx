import { Suspense } from "react";
import CatalogListingView from "@/modules/storefront/components/listing/CatalogListingView";
import ListingSearchView from "@/modules/storefront/components/listing/ListingSearchView";
import { getListingPageData } from "@/modules/storefront/server/queries";

export const revalidate = 86400; // 24h (ISR) — catalog shell; `?q=` loads client-side

export default async function ListingSearchPage() {
  const { catalogProducts, categoryLabels, popularCategories } =
    await getListingPageData();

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
