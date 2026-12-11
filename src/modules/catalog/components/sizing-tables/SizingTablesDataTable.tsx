"use client";

import { useRouter } from "next/navigation";
import { ColumnName, TableAction } from "@/components/admin/data-table/columns";
import { DataTable } from "@/components/admin/data-table/DataTable";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import {
  createSizingTableAction,
  deleteSizingTableAction,
} from "@/modules/catalog/actions";
import { SizingTable, SizingTableWithId } from "@/modules/catalog/schemas";

export default function SizingTablesDataTable({
  data,
}: {
  data: SizingTableWithId[] | null;
}) {
  const filteredData = data?.filter((table) => table.name !== "");

  const columnNames: ColumnName<SizingTableWithId>[] = [
    { attributeName: "name", displayName: "Nazwa" },
  ];

  const router = useRouter();
  const { showToast } = useToast();
  const run = useRunAction();

  const actions: TableAction[] = [
    {
      name: "Edytuj",
      onClick: (id) => {
        router.push(`/admin-panel/sizing-tables/${id}`);
      },
    },
    {
      name: "Usuń",
      onClick: (id) => {
        if (id === undefined) {
          showToast("Nie można usunąć tabeli rozmiarów", "error");
          return;
        }
        handleDeleteSizingTable(id);
      },
    },
  ];

  const { showDialog } = useConfirmDialog();

  const handleDeleteSizingTable = (id: string) => {
    showDialog({
      message: "Czy na pewno chcesz usunąć tę tabelę rozmiarów?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        if (
          await run(
            deleteSizingTableAction({ id }),
            "Nie udało się usunąć tabeli rozmiarów",
          )
        ) {
          showToast("Tabela rozmiarów została usunięta", "success");
        }
      },
    });
  };

  const renderRowSubComponent = (row: SizingTableWithId) => {
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Rozmiar</TableHead>
            <TableHead>Długość wkładki</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {row.insoleLengths.map((size) => (
            <TableRow key={size.size}>
              <TableCell>{size.size}</TableCell>
              <TableCell>{size.insoleLength}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  const handleCreateSizingTable = async () => {
    const newSizingTable: SizingTable = {
      name: "",
      insoleLengths: [],
      sizingAccuracy: "normalna",
    };

    const result = await run(
      createSizingTableAction(newSizingTable),
      "Nie udało się utworzyć tabeli rozmiarów",
    );
    if (!result) return;
    router.push(`/admin-panel/sizing-tables/${result.data.id}`);
  };

  return (
    <>
      <Button onClick={handleCreateSizingTable}>Utwórz nową</Button>
      <DataTable
        data={filteredData || []}
        columnNames={columnNames}
        actions={actions}
        renderRowSubComponent={renderRowSubComponent}
        searchPlaceholder="Szukaj tabeli"
        searchColumns={["name"]}
        disableSelection={true}
      />
    </>
  );
}
