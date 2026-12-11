"use client";

import { useForm } from "react-hook-form";
import { useDialogWindow } from "@/app/providers/DialogWindowProvider";
import { Button } from "@/components/ui/button";
import { Form, FormField } from "@/components/ui/form";
import { useToast } from "@/hooks/useToast";
import { updateLegacyProductAction } from "@/modules/catalog/actions";
import type { SizingTableWithId } from "@/modules/catalog/schemas";
import { CatalogListsProvider } from "../CatalogListsProvider";
import { callAction } from "../helpers/callAction";
import SizingTableSelector from "../sizing-tables/SizingTableSelector";

export default function AddSizingTableButton({
  productId,
  sizingTables,
}: {
  productId: string;
  sizingTables: SizingTableWithId[];
}) {
  const { openDialog } = useDialogWindow();
  const { showToast } = useToast();

  const form = useForm({
    defaultValues: {
      sizingTableId: "",
    },
  });

  const addSizingTable = async (productId: string) => {
    openDialog({
      title: "Dodaj tabelę rozmiarów",
      content: (
        <div className="min-h-[500px]">
          <CatalogListsProvider sizingTables={sizingTables}>
            <Form {...form}>
              <FormField
                control={form.control}
                name="sizingTableId"
                render={({ field }) => (
                  <SizingTableSelector
                    onChange={field.onChange}
                    value={field.value}
                  />
                )}
              />
            </Form>
          </CatalogListsProvider>
        </div>
      ),
      onConfirm: async () => {
        const data = form.getValues();
        const sizingTableId = data.sizingTableId;

        const result = await callAction(
          updateLegacyProductAction({ id: productId, data: { sizingTableId } }),
        );
        if (result.ok) {
          showToast("Tabela rozmiarów została dodana.", "success");
        } else {
          showToast("Nie udało się dodać tabeli rozmiarów.", "error");
        }
      },
    });
  };

  return (
    <Button onClick={() => addSizingTable(productId)}>
      Dodaj tabelę rozmiarów
    </Button>
  );
}
