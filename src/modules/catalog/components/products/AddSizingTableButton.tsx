"use client";

import { useForm } from "react-hook-form";
import { Button } from "@/components/admin/ui/button";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Form, FormField } from "@/components/ui/form";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { updateLegacyProductAction } from "@/modules/catalog/actions";
import type { SizingTableWithId } from "@/modules/catalog/schemas";
import { CatalogListsProvider } from "../CatalogListsProvider";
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
  const run = useRunAction();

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

        const result = await run(
          updateLegacyProductAction({ id: productId, data: { sizingTableId } }),
          "Nie udało się dodać tabeli rozmiarów",
        );
        if (result) showToast("Tabela rozmiarów została dodana.", "success");
      },
    });
  };

  return (
    <Button onClick={() => addSizingTable(productId)}>
      Dodaj tabelę rozmiarów
    </Button>
  );
}
