"use client";

import { ColumnDef, ColumnFiltersState } from "@tanstack/react-table";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnName, TableAction } from "@/components/admin/data-table/columns";
import { DataTable } from "@/components/admin/data-table/DataTable";
import {
  CategoryWithId,
  ProductWithId,
  RootCategory,
} from "@/modules/catalog/schemas";
import { useProductTypeContext } from "../ProductsTypeContext";
import CategoryFilterSelector from "./CategoryFilterSelector";
import RootCategoryFilterSelector from "./RootCategoryFilterSelector";

const filterColumns: ColumnDef<ProductWithId>[] = [
  {
    accessorKey: "rootCategory",
    id: "rootCategory",
    header: "Kategoria główna",
    cell: () => null,
    enableSorting: false,
    enableColumnFilter: true,
    enableHiding: false,
    filterFn: "equalsString",
  },
  {
    accessorKey: "categoryId",
    id: "categoryId",
    header: "Kategoria",
    cell: () => null,
    enableSorting: false,
    enableColumnFilter: true,
    enableHiding: false,
    filterFn: "equalsString",
  },
];

const ACCESSORY_COLUMNS: ColumnName<ProductWithId>[] = [
  { attributeName: "brand", displayName: "Marka" },
  { attributeName: "manufacturerCode", displayName: "Kod producenta" },
  { attributeName: "purchasePrice", displayName: "Cena zakupu" },
  { attributeName: "suggestedPrice", displayName: "Cena sugerowana" },
];
const SHOE_COLUMNS: ColumnName<ProductWithId>[] = [
  ...ACCESSORY_COLUMNS,
  { attributeName: "colorVariants", displayName: "Warianty" },
];

export default function ProductsDataTable({
  data,
  categories,
}: {
  data: ProductWithId[];
  categories: CategoryWithId[];
}) {
  const { productType } = useProductTypeContext();
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [rootCategoryFilter, setRootCategoryFilter] = useState<
    RootCategory | "all"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState<string | "all">("all");

  const router = useRouter();

  // A new array takes the table back to the first page, so it is kept between renders.
  const rows = useMemo(
    () => data.filter((product) => product.productType === productType),
    [data, productType],
  );

  useEffect(() => {
    setRootCategoryFilter("all");
    setCategoryFilter("all");
    setColumnFilters([]);
  }, [productType]);

  const handleRootCategoryChange = useCallback(() => {
    setCategoryFilter("all");
    setColumnFilters((prev) =>
      prev.filter((filter) => filter.id !== "categoryId"),
    );
  }, []);

  const toolbarFilters = useMemo(
    () =>
      function renderToolbarFilters({
        setColumnFilters: setTableColumnFilters,
      }: {
        setColumnFilters: typeof setColumnFilters;
      }) {
        return (
          <>
            <RootCategoryFilterSelector
              rootCategoryFilter={rootCategoryFilter}
              setRootCategoryFilter={setRootCategoryFilter}
              setColumnFilters={setTableColumnFilters}
              productType={productType}
              onRootCategoryChange={handleRootCategoryChange}
            />
            <CategoryFilterSelector
              categoryFilter={categoryFilter}
              setCategoryFilter={setCategoryFilter}
              setColumnFilters={setTableColumnFilters}
              categories={categories}
              rootCategoryFilter={rootCategoryFilter}
              productType={productType}
            />
          </>
        );
      },
    [
      rootCategoryFilter,
      categoryFilter,
      categories,
      productType,
      handleRootCategoryChange,
    ],
  );

  const actions: TableAction[] = [
    {
      name: "Zobacz dane",
      onClick: (id) => {
        window.open(
          `/admin-panel/create-products/product-data/${id}`,
          "_blank",
          "noopener,noreferrer",
        );
      },
    },
    {
      name: "Edytuj parametry",
      onClick: (id) => {
        router.push(`/admin-panel/products/parameters/${id}`);
      },
    },
    {
      name: "Edytuj zdjęcia",
      onClick: (id) => {
        router.push(`/admin-panel/products/images/${id}`);
      },
    },
    {
      name: "Edytuj opis",
      onClick: (id) => {
        router.push(`/admin-panel/products/description/${id}`);
      },
    },
  ];

  return (
    <DataTable
      data={rows}
      columnNames={productType === "obuwie" ? SHOE_COLUMNS : ACCESSORY_COLUMNS}
      actions={actions}
      searchPlaceholder="Szukaj produktu"
      searchColumns={["brand", "manufacturerCode"]}
      hasImages={true}
      imageAttribute="samplePhoto"
      filterColumns={filterColumns}
      defaultHiddenColumnIds={["rootCategory", "categoryId"]}
      columnFilters={columnFilters}
      onColumnFiltersChange={setColumnFilters}
      renderToolbarFilters={toolbarFilters}
    />
  );
}
