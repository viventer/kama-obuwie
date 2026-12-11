"use client";

import { useRouter } from "next/navigation";
import { useConfirmDialog } from "@/app/providers/ConfirmDialogProvider";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { ColumnName, TableAction } from "@/lib/dataTableColumns";
import {
  createCategoryAction,
  deleteCategoryAction,
} from "@/modules/catalog/actions";
import {
  Category,
  CategoryWithAllegroCategoryName,
} from "@/modules/catalog/schemas";
import { callAction } from "../helpers/callAction";

export default function CategoriesDataTable({
  data,
}: {
  data: CategoryWithAllegroCategoryName[] | null;
}) {
  const columnNames: ColumnName<CategoryWithAllegroCategoryName>[] = [
    { attributeName: "name", displayName: "Nazwa" },
    { attributeName: "rootCategory", displayName: "Kategoria główna" },
  ];

  const router = useRouter();
  const { showToast } = useToast();

  const actions: TableAction[] = [
    {
      name: "Edytuj",
      onClick: (id) => {
        router.push(`/admin-panel/categories/${id}`);
      },
    },
    {
      name: "Usuń",
      onClick: (id) => {
        if (id === undefined) {
          showToast("Nie można usunąć kategorii", "error");
          return;
        }
        handleDeleteCategory(id);
      },
    },
  ];

  const { showDialog } = useConfirmDialog();

  const handleDeleteCategory = (id: string) => {
    showDialog({
      message: "Czy na pewno chcesz usunąć tę kategorię?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        const result = await callAction(deleteCategoryAction({ id }));
        if (result.ok) {
          showToast("Kategoria została usunięta", "success");
        } else {
          showToast(result.error.message, "error");
        }
      },
    });
  };

  const renderRowSubComponent = (row: CategoryWithAllegroCategoryName) => {
    return (
      <div className="flex flex-col gap-2 px-4 py-2">
        <p>
          <b>Parametry wariantowe: </b>
          {row.variantParameters.join(", ") || "brak"}
        </p>
        <p>
          <b>Kategoria Allegro: </b>
          {row.allegroCategoryName || "brak"}
        </p>
      </div>
    );
  };

  const handleCreateCategory = async () => {
    const newCategory: Category = {
      name: "Nowa kategoria",
      allegroCategoryId: "",
      variantParameters: [],
      rootCategory: "obuwie męskie",
    };

    const result = await callAction(createCategoryAction(newCategory));
    if (!result.ok) {
      showToast(
        `Nie udało się utworzyć kategorii: ${result.error.message}`,
        "error",
      );
      return;
    }
    router.push(`/admin-panel/categories/${result.data.id}`);
    showToast("Kategoria została utworzona", "success");
  };

  return (
    <>
      <Button onClick={handleCreateCategory}>Utwórz nową</Button>
      <DataTable
        data={data || []}
        columnNames={columnNames}
        actions={actions}
        renderRowSubComponent={renderRowSubComponent}
        searchPlaceholder="Szukaj kategorii"
        searchColumns={["name"]}
        disableSelection={true}
      />
    </>
  );
}
