"use client";

import { ChevronLeft } from "lucide-react";
import { useMemo } from "react";
import {
  isShoeRootCategory,
  RootCategory,
  SHOE_ROOT_CATEGORIES,
  SHOE_ROOT_LABELS,
} from "@/modules/catalog/schemas";
import FilterChipGroup from "../FilterChipGroup";
import { useListingFilters } from "../ListingFiltersContext";

const rootLabel = (root: RootCategory | undefined): string | undefined =>
  isShoeRootCategory(root) ? SHOE_ROOT_LABELS[root] : undefined;

export default function MobileCategoryPathBar() {
  const {
    enableCategoryFilter,
    state,
    facets,
    filteredProducts,
    categoryLabels,
    setRootCategory,
    setCategoryId,
    clearRootCategory,
    clearCategoryId,
  } = useListingFilters();

  const genderOptions = useMemo(() => {
    const present = new Set<string>();
    for (const product of filteredProducts) {
      if (isShoeRootCategory(product.rootCategory)) {
        present.add(product.rootCategory);
      }
    }
    return SHOE_ROOT_CATEGORIES.filter((root) => present.has(root)).map(
      (root) => ({
        value: root,
        label: SHOE_ROOT_LABELS[root],
      }),
    );
  }, [filteredProducts]);

  if (!enableCategoryFilter) return null;

  const hasCategory = Boolean(state.categoryId);
  const hasRoot = Boolean(state.rootCategory);
  const showPath = hasRoot || hasCategory;

  const currentLabel = hasCategory
    ? categoryLabels[state.categoryId!] || state.categoryId
    : rootLabel(state.rootCategory);

  const parentLabel = hasCategory
    ? rootLabel(state.rootCategory) || "Wszystkie kategorie"
    : "Wszystkie kategorie";

  const categoryOptions = facets.categories.map((category) => ({
    value: category.id,
    label: category.label,
  }));

  return (
    <div className="md:hidden mb-3">
      {showPath && (
        <>
          <button
            type="button"
            onClick={() => {
              if (state.categoryId) {
                clearCategoryId();
                return;
              }
              clearRootCategory();
            }}
            aria-label={`Wróć do: ${parentLabel}`}
            className="inline-flex items-center gap-0.5 -ml-1 mb-1 text-sm font-medium cursor-pointer hover:text-primary"
          >
            <ChevronLeft className="size-4" />
            {parentLabel}
          </button>
          {currentLabel && (
            <p className="text-sm text-muted-foreground mb-2">
              W kategorii „<span className="capitalize">{currentLabel}</span>”
            </p>
          )}
        </>
      )}

      {!hasRoot && !hasCategory && genderOptions.length > 0 && (
        <FilterChipGroup
          type="single"
          options={genderOptions}
          selected=""
          onChange={(value) => {
            if (!value) return;
            setRootCategory(value as RootCategory);
          }}
        />
      )}

      {hasRoot && !hasCategory && categoryOptions.length > 0 && (
        <FilterChipGroup
          type="single"
          options={categoryOptions}
          selected=""
          itemClassName="capitalize"
          onChange={(value) => {
            if (!value) return;
            setCategoryId(value);
          }}
        />
      )}
    </div>
  );
}
