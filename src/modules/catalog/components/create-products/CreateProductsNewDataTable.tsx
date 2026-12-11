"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConfirmDialog } from "@/app/providers/ConfirmDialogProvider";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { ColumnName, TableAction } from "@/lib/dataTableColumns";
import {
  deleteProductAction,
  moveProductStageAction,
} from "@/modules/catalog/actions";
import { ProductWithId, ProductWithStatus } from "@/modules/catalog/schemas";
import { callAction } from "../helpers/callAction";
import { useProductTypeContext } from "../ProductsTypeContext";

export default function CreateProductsNewDataTable({
  data,
}: {
  data: ProductWithId[] | null;
}) {
  const { productType } = useProductTypeContext();
  const [filteredData, setFilteredData] = useState<ProductWithStatus[] | null>(
    null,
  );

  const elementaryColumnNames = [
    { attributeName: "brand", displayName: "Marka" },
    { attributeName: "manufacturerCode", displayName: "Kod producenta" },
    { attributeName: "purchasePrice", displayName: "Cena zakupu" },
  ];
  const shoesProductColumnNames = [
    ...elementaryColumnNames,
    { attributeName: "colorVariants", displayName: "Warianty" },
  ];
  const [columnNames, setColumnNames] = useState<
    ColumnName<ProductWithStatus>[]
  >(elementaryColumnNames);

  useEffect(() => {
    if (!data) {
      return;
    }

    const newData = data.filter(
      (product) => product.productType === productType,
    );
    const newDataWithStatus: ProductWithStatus[] = newData.map((product) => {
      const areColorVariantsValid =
        !!product.colorVariants &&
        product.colorVariants.length > 0 &&
        product.colorVariants[0]?.color !== "";

      const isValid =
        product.manufacturerCode.length >= 3 &&
        (productType === "akcesoria" || areColorVariantsValid) &&
        product.purchasePrice > 0 &&
        product.suggestedPrice > 0;

      return { ...product, isReady: isValid };
    });
    setFilteredData(newDataWithStatus);

    if (
      productType === "obuwie" &&
      columnNames.length !== shoesProductColumnNames.length
    ) {
      setColumnNames(shoesProductColumnNames);
    } else if (productType === "akcesoria") {
      setColumnNames(elementaryColumnNames);
    }
  }, [data, productType]);

  const router = useRouter();
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();

  const handleDeleteProduct = async (id: string) => {
    showDialog({
      message: "Czy na pewno chcesz usunąć ten produkt?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        const result = await callAction(deleteProductAction({ id }));
        if (result.ok) {
          showToast("Produkt został usunięty", "success");
        } else {
          showToast(
            `Nie udało się usunąć produktu: ${result.error.message}`,
            "error",
          );
        }
      },
    });
  };

  const actions: TableAction[] = [
    {
      name: "Przenieś dalej",
      onClick: async (id) => {
        try {
          const productData = filteredData?.find(
            (product) => product.id === id,
          );
          if (!productData || !productData.isReady) {
            showToast(
              "Nie można przenieść produktu. Uzupełnij wszystkie wymagane parametry.",
              "error",
            );
            return;
          }

          const moved = await callAction(
            moveProductStageAction({ id: id ?? "", stage: "photos" }),
          );
          if (!moved.ok) {
            showToast(
              `Nie można przenieść produktu: ${moved.error.message}`,
              "error",
            );
            return;
          }
          showToast(
            "Produkt został przeniesiony do kolejnego etapu.",
            "success",
          );
        } catch (err) {
          showToast(`Nie można przenieść produktu: ${err}`, "error");
        }
      },
    },
    {
      name: "Edytuj",
      onClick: (id) => {
        router.push(`/admin-panel/create-products/new/${id}`);
      },
    },
    {
      name: "Usuń",
      onClick: (id) => {
        if (id === undefined) {
          showToast("Nie można usunąć produktu", "error");
          return;
        }
        handleDeleteProduct(id);
      },
    },
  ];

  const handleCreateProduct = async () => {
    router.push("/admin-panel/create-products/new/form");
  };

  return (
    <>
      <Button onClick={handleCreateProduct}>Utwórz nowy</Button>
      <DataTable
        data={filteredData || []}
        columnNames={columnNames}
        actions={actions}
        searchPlaceholder="Szukaj produktu"
        searchColumns={["brand", "manufacturerCode"]}
        hasImages={true}
        imageAttribute="samplePhoto"
        imageFolderPath={`products/sample-photos/${productType}`}
        isReadyAttribute="isReady"
      />
    </>
  );
}
