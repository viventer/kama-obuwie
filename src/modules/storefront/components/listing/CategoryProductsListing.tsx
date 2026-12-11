"use client";

import { Suspense } from "react";
import { ProductListingData, RootCategory } from "@/modules/catalog/schemas";
import { PRODUCTS_PER_PAGE } from "@/modules/storefront/listingFilters/types";
import { groupVariantsByProductId } from "@/modules/storefront/listingVariants";
import DesktopFiltersBar from "./filters/DesktopFiltersBar";
import {
  ListingFiltersProvider,
  useListingFilters,
} from "./filters/ListingFiltersContext";
import MobileCategoryPathBar from "./filters/mobile/MobileCategoryPathBar";
import MobileFiltersBar from "./filters/mobile/MobileFiltersBar";
import SelectedFiltersSticky from "./filters/SelectedFiltersSticky";
import ListingPagination from "./ListingPagination";
import ProductGrid from "./ProductGrid";

function CategoryProductsListingInner() {
  const { filteredProducts, pageProducts, page, variantsByProductId } =
    useListingFilters();

  return (
    <>
      <DesktopFiltersBar />
      <MobileCategoryPathBar />
      <SelectedFiltersSticky />

      {filteredProducts.length > 0 ? (
        <ProductGrid
          products={pageProducts}
          priorityCount={page === 1 ? 6 : 0}
          variantsByProductId={variantsByProductId}
        />
      ) : (
        <div className="text-lg">
          Nie znaleziono produktów spełniających podane kryteria.
        </div>
      )}

      <ListingPagination />
      <MobileFiltersBar />
    </>
  );
}

export default function CategoryProductsListing({
  products,
  rootCategory,
  enableCategoryFilter = false,
  categoryLabels = {},
  defaultSortLabel,
}: {
  products: ProductListingData[];
  rootCategory?: RootCategory;
  enableCategoryFilter?: boolean;
  categoryLabels?: Record<string, string>;
  defaultSortLabel?: string;
}) {
  return (
    <Suspense
      fallback={
        <ProductGrid
          products={products.slice(0, PRODUCTS_PER_PAGE)}
          priorityCount={6}
          variantsByProductId={groupVariantsByProductId(products)}
        />
      }
    >
      <ListingFiltersProvider
        products={products}
        rootCategory={rootCategory}
        enableCategoryFilter={enableCategoryFilter}
        categoryLabels={categoryLabels}
        defaultSortLabel={defaultSortLabel}
      >
        <CategoryProductsListingInner />
      </ListingFiltersProvider>
    </Suspense>
  );
}
