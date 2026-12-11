"use client";

import {
  RootCategory,
  SHOE_ROOT_CATEGORIES,
  SHOE_ROOT_LABELS,
} from "@/modules/catalog/schemas";
import FilterChipGroup from "./FilterChipGroup";
import { useListingFilters } from "./ListingFiltersContext";

export default function CategoryStageFilters() {
  const {
    enableCategoryFilter,
    state,
    facets,
    setRootCategory,
    setCategoryId,
  } = useListingFilters();

  if (!enableCategoryFilter) return null;

  const rootSelected = state.rootCategory || "all";
  const categoryOptions = state.rootCategory
    ? facets.categories.map((c) => ({
        value: c.id,
        label: `${c.label} (${c.count})`,
      }))
    : [];

  return (
    <div className="flex flex-col gap-4 w-full">
      <div>
        <FilterChipGroup
          type="single"
          options={[
            { value: "all", label: "Wszystkie" },
            ...SHOE_ROOT_CATEGORIES.map((root) => ({
              value: root,
              label: SHOE_ROOT_LABELS[root],
            })),
          ]}
          selected={rootSelected}
          onChange={(value) => {
            if (!value || value === "all") {
              setRootCategory(undefined);
              return;
            }
            setRootCategory(value as RootCategory);
          }}
        />
      </div>

      {categoryOptions.length > 0 && (
        <div>
          <p className="font-medium mb-2 text-sm">Kategoria</p>
          <FilterChipGroup
            type="single"
            options={[{ value: "all", label: "Wszystkie" }, ...categoryOptions]}
            selected={state.categoryId || "all"}
            itemClassName="capitalize"
            onChange={(value) => {
              if (!value || value === "all") {
                setCategoryId(undefined);
                return;
              }
              setCategoryId(value);
            }}
          />
        </div>
      )}
    </div>
  );
}
