import { CellContext, flexRender, Row } from "@tanstack/react-table";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { TableCell, TableRow } from "@/components/ui/table";
import { getImageUrl } from "@/lib/image-url";

export default function DataTableRowWithImage<T>({
  row,
  imageAttribute,
  isReadyAttribute,
  onRowClick,
  additionalContent,
}: {
  row: Row<T>;
  imageAttribute: keyof T;
  isReadyAttribute?: keyof T;
  onRowClick?: (row: Row<T>) => void;
  additionalContent?: (row: T) => React.ReactNode;
}) {
  const image = row.original[imageAttribute] as string | undefined;
  const isReady = isReadyAttribute && row.original[isReadyAttribute];

  const checkboxCell = row
    .getVisibleCells()
    .find((cell) => cell.column.id === "select");
  const checkboxCellColumnDef = checkboxCell?.column.columnDef.cell;
  const checkboxCellContext = checkboxCell?.getContext() as CellContext<T, T>;
  const actionsCell = row
    .getVisibleCells()
    .find((cell) => cell.column.id === "actions");
  const actionsCellColumnDef = actionsCell?.column.columnDef.cell;
  const actionsCellContext = actionsCell?.getContext() as CellContext<T, T>;

  return (
    <TableRow
      data-state={row.getIsExpanded() ? "expanded" : undefined}
      className="flex w-full min-w-0 items-center justify-between gap-2 hover:bg-muted/50 transition-colors"
      onClick={(e) => {
        const target = e.target as HTMLElement;

        // Sprawdź czy użytkownik zaznacza tekst
        const selection = window.getSelection();
        if (selection && selection.toString().length > 0) {
          return;
        }

        // Sprawdź czy kliknięto na elementy, które nie powinny wywołać akcji wiersza
        if (
          target.closest("button") ||
          target.closest("[role='menu']") ||
          target.closest("[data-ignore-row-click]") ||
          target.closest("[data-selectable-text]")
        ) {
          return;
        }

        row.toggleExpanded();
        if (onRowClick) {
          onRowClick(row);
        }
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <TableCell className="shrink-0 cursor-pointer">
          {flexRender(checkboxCellColumnDef, checkboxCellContext)}
        </TableCell>
        <TableCell className="flex min-w-0 flex-1 items-center gap-4 overflow-hidden whitespace-normal cursor-pointer">
          {image ? (
            <Image
              src={getImageUrl(image)}
              alt="Product Image"
              width={128}
              height={128}
              className={`size-16 sm:size-32 shrink-0 object-contain bg-primary/15 border-b-[0.2rem] ${
                isReady
                  ? "border-b-success"
                  : isReadyAttribute
                    ? "border-b-destructive"
                    : "border-b-primary"
              } border-l-solid`}
            />
          ) : (
            <ImageIcon className="size-16 sm:size-32 shrink-0" />
          )}
          <section
            className="min-w-0 flex-1 overflow-hidden"
            data-selectable-text
          >
            {row.getVisibleCells().map((cell) => {
              const parameterName = cell.column.columnDef.header as string;
              if (typeof parameterName !== "string") {
                return null;
              }
              return (
                <p key={cell.id} className="select-text cursor-text truncate">
                  <b className="max-[400px]:hidden">{parameterName}: </b>
                  <span className="select-text">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </span>
                </p>
              );
            })}
          </section>
        </TableCell>
        {additionalContent && (
          <TableCell className="shrink-0">
            {additionalContent(row.original)}
          </TableCell>
        )}
      </div>

      <TableCell className="block shrink-0 cursor-pointer">
        {flexRender(actionsCellColumnDef, actionsCellContext)}
      </TableCell>
    </TableRow>
  );
}
