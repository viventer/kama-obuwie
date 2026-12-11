"use client";

import {
  ColumnDef,
  ColumnFiltersState,
  ExpandedState,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  RowSelectionState,
  SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { CheckCircle, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import IconButton from "@/components/admin/IconButton";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/useToast";
import {
  createReturnFormAction,
  recordTransferRefundAction,
} from "@/modules/returns/actions";
import { returnStatusTranslations } from "@/modules/returns/constants";
import { useRefundResult } from "@/modules/returns/hooks/useRefundResult";
import { REFUND_REFUSALS } from "@/modules/returns/refund-method";
import type { ReturnWithOrder } from "@/modules/returns/schemas";
import RefundTransferDetails from "../RefundTransferDetails";
import { ReturnBuyerDataDisplay } from "./ReturnBuyerDataDisplay";
import { ReturnInfoDisplay } from "./ReturnInfoDisplay";
import { ReturnItemsDisplay } from "./ReturnItemsDisplay";

const ORDER_MISSING = "Aplikacja nie ma zamówienia z tego zwrotu.";

interface ReturnsDataTableProps {
  returns: ReturnWithOrder[];
}

export default function ReturnsDataTable({ returns }: ReturnsDataTableProps) {
  const [pagination, setPagination] = useState<{
    pageIndex: number;
    pageSize: number;
  }>({
    pageIndex: 0,
    pageSize: 30,
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [globalFilter, setGlobalFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const { openDialog } = useDialogWindow();
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();
  const handleRefund = useRefundResult();
  const router = useRouter();

  const handleApproveAndRefund = ({
    order,
    items,
    refund,
  }: ReturnWithOrder) => {
    if (!order) {
      showToast(ORDER_MISSING, "error");
      return;
    }
    if (order.refundMethod === "ALLEGRO") {
      router.push(`/admin-panel/orders/allegro/send-refund/${order.id}`);
      return;
    }
    if (order.refundMethod !== "TRANSFER") {
      showToast(REFUND_REFUSALS[order.refundMethod], "error");
      return;
    }

    openDialog({
      title: "Zwróć wpłatę przelewem",
      content: <RefundTransferDetails accountData={refund?.bankAccount} />,
      description: REFUND_REFUSALS.TRANSFER,
      confirmText: "Wpłata została zwrócona",
      cancelText: "Anuluj",
      hasCancelButton: true,
      onConfirm: () =>
        handleRefund(() =>
          recordTransferRefundAction({
            orderId: order.id,
            items: items.map(({ offerId, quantity }) => ({
              offerId,
              quantity,
            })),
          }),
        ),
    });
  };

  const handleDownloadDocument = async ({ order, items }: ReturnWithOrder) => {
    if (!order) {
      showToast(ORDER_MISSING, "error");
      return;
    }
    startLoading();
    const result = await createReturnFormAction({
      orderId: order.id,
      items,
    }).catch(() => null);
    stopLoading();
    if (!result?.ok) {
      showToast(
        result?.error.message ?? "Nie udało się wygenerować formularza zwrotu",
        "error",
      );
      return;
    }
    window.open(result.data, "_blank");
    showToast("Dokument zostanie pobrany", "success");
  };

  const columns: ColumnDef<ReturnWithOrder>[] = [
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Zaznacz wszystkie"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Zaznacz wiersz"
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    // Ukryte kolumny dla wyszukiwania
    {
      accessorKey: "referenceNumber",
      header: "Numer zwrotu",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: false,
      size: 0,
      meta: { hidden: true },
    },
    {
      accessorFn: (row) => row.buyer.login,
      id: "buyerLogin",
      header: "Login kupującego",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: false,
      size: 0,
      meta: { hidden: true },
    },
    {
      accessorFn: (row) => row.buyer.email,
      id: "buyerEmail",
      header: "Email kupującego",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: false,
      size: 0,
      meta: { hidden: true },
    },
    {
      accessorFn: (row) => row.items.map((item) => item.name).join(" "),
      id: "itemNames",
      header: "Nazwy produktów",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: false,
      size: 0,
      meta: { hidden: true },
    },
    // Kolumna dla filtrowania po statusie
    {
      accessorKey: "status",
      header: "Status",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: true,
      filterFn: (row, columnId, filterValue) => {
        if (!filterValue) return true;
        return row.getValue(columnId) === filterValue;
      },
      size: 0,
      meta: { hidden: true },
    },
    {
      id: "returnInfo",
      header: "Dane zwrotu",
      cell: ({ row }) => <ReturnInfoDisplay return={row.original} />,
      enableSorting: false,
    },
    {
      id: "additionalData",
      header: "Dane kupującego",
      cell: ({ row }) => <ReturnBuyerDataDisplay return={row.original} />,
      enableSorting: false,
    },
    {
      id: "items",
      header: "Produkty",
      cell: ({ row }) => <ReturnItemsDisplay return={row.original} />,
      enableSorting: false,
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex items-center gap-2 flex-col">
          <IconButton
            className="text-primary hover:text-primary"
            onClick={() => handleApproveAndRefund(row.original)}
            title="Zatwierdź i zwróć wpłatę"
          >
            <CheckCircle className="size-4" />
          </IconButton>
          <IconButton
            className="text-primary hover:text-primary"
            onClick={() => handleDownloadDocument(row.original)}
            title="Pobierz dokument potwierdzający"
          >
            <Download className="size-4" />
          </IconButton>
        </div>
      ),
      enableSorting: false,
      enableHiding: false,
    },
  ];

  const usefulStatuses = [
    "CREATED",
    "DISPATCHED",
    "IN_TRANSIT",
    "DELIVERED",
    "FINISHED",
    "REJECTED",
    "COMISSION_REFUNDED",
  ];
  const filteredStatuses = Object.entries(returnStatusTranslations).filter(
    ([key]) => usefulStatuses.includes(key),
  );

  // Opcje statusów do filtrowania
  const statusOptions = [
    { name: "Wszystkie statusy", value: "ALL" },
    ...filteredStatuses.map(([key, value]) => ({
      name: value,
      value: key,
    })),
  ];

  // Funkcja do obsługi zmiany filtru statusu
  const handleStatusFilterChange = (status: string) => {
    setStatusFilter(status);
    setColumnFilters((prev) => [
      ...prev.filter((filter) => filter.id !== "status"),
      ...(status !== "ALL" ? [{ id: "status", value: status }] : []),
    ]);
  };

  const table = useReactTable({
    data: returns,
    columns,
    getRowId: (row) => row.id,
    state: {
      globalFilter,
      sorting,
      columnFilters,
      columnVisibility: {
        ...columnVisibility,
        // Ukryj kolumny pomocnicze
        referenceNumber: false,
        buyerLogin: false,
        buyerEmail: false,
        itemNames: false,
        status: false,
      },
      rowSelection,
      expanded,
      pagination,
    },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onExpandedChange: setExpanded,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
  });

  return (
    <div className="w-full max-h-[70svh] max-w-[1440px]">
      {/* Pole wyszukiwania i filtry */}
      <div className="flex flex-col sm:flex-row gap-4 py-4">
        <Input
          placeholder="Szukaj zwrotów"
          value={globalFilter}
          onChange={(event) => setGlobalFilter(event.target.value)}
          className="max-w-xs"
        />
        <div className="max-w-xs">
          <Select value={statusFilter} onValueChange={handleStatusFilterChange}>
            <SelectTrigger className="w-[250px]">
              <SelectValue placeholder="Filtruj po statusie" />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabela */}
      <div className="rounded-md border max-h-[60svh] overflow-auto scrollbar">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <Fragment key={row.id}>
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                </Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  Brak zwrotów.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-end space-x-2 py-4">
        <div className="flex-1 text-sm text-muted-foreground">
          wybrano {table.getSelectedRowModel().rows.length} z{" "}
          {table.getFilteredRowModel().rows.length} rzędów.
        </div>
        <div className="space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
