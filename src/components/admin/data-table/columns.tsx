import { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/admin/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/admin/ui/dropdown-menu";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { ColorVariant } from "@/modules/catalog/schemas";

export type ColumnName = {
  attributeName: string;
  displayName: string;
};

export type TableAction = {
  name: string;
  onClick: (id?: string) => void;
};

function getDataColumns<T>(columnNames: ColumnName[]): ColumnDef<T, unknown>[] {
  return columnNames.map(({ attributeName, displayName }) => ({
    accessorKey: attributeName,
    header: displayName,
    cell: ({ row }) => {
      if (attributeName === "colorVariants") {
        const value = row.getValue(attributeName) as ColorVariant[];
        const colors = value.map((colorVariant: ColorVariant) => {
          const colorVariantName = getColorVariantName(colorVariant);
          return colorVariantName;
        });
        return colors.join(", ");
      }
      const value = row.getValue(attributeName) || "brak";
      return Array.isArray(value) ? value.join(", ") : value;
    },
  }));
}

export function getDataTableColumns<T extends { id: string }>(
  columnNames: ColumnName[],
  tableActions?: TableAction[],
): ColumnDef<T, unknown>[] {
  const dataColumns = getDataColumns<T>(columnNames);

  if (!tableActions || tableActions.length === 0) {
    return [...dataColumns];
  }

  const actionColumn: ColumnDef<T, unknown> = {
    id: "actions",
    enableHiding: false,
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Otwórz menu</span>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {tableActions?.map((action) => (
            <DropdownMenuItem
              key={action.name}
              onClick={() => action.onClick(row.original.id)}
            >
              {action.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  };

  return [...dataColumns, actionColumn];
}
