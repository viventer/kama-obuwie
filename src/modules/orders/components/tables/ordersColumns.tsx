"use client";

import { ColumnDef } from "@tanstack/react-table";
import { FilePlus2Icon, Mail, MoreHorizontal, PackageIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDialogWindow } from "@/app/providers/DialogWindowProvider";
import IconButton from "@/components/admin/IconButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/useToast";
import { TableAction } from "@/lib/dataTableColumns";
import {
  markInvoiceAddedAction,
  markMessageReadAction,
} from "@/modules/orders/actions";
import { useRunAction } from "@/modules/orders/hooks/useRunAction";
import { StoredOrder } from "@/modules/orders/schemas";
import InvoiceInfo from "../InvoiceInfo";
import ShipmentsDialogContent from "../ShipmentsDialogContent";
import OrderCostDisplay from "./OrderCostDisplay";
import { OrderInfoDisplay } from "./OrderInfoDisplay";
import { OrderLineItemDisplay } from "./OrderLineItemDisplay";

const hiddenSearchColumn = {
  cell: () => null,
  enableSorting: false,
  enableColumnFilter: false,
  size: 0,
  meta: { hidden: true },
} as const;

function OrderRowActions({
  order,
  actions,
}: {
  order: StoredOrder;
  actions: TableAction[];
}) {
  const router = useRouter();
  const { openDialog } = useDialogWindow();
  const { showToast } = useToast();
  const run = useRunAction();

  const createLabel = async () => {
    // D-AL2-1: zamówienia z zamkniętego konta AL2 nie trafiają do Allegro.
    if (order.salesChannel === "AL2") {
      showToast(
        "Konto Allegro AL2 jest zamknięte. Nie można utworzyć etykiety.",
        "error",
      );
      return;
    }
    if (order.salesChannel !== "AL1") {
      router.push(`/admin-panel/orders/create-label/${order.id}`);
      return;
    }

    const openLabelForm = () =>
      router.push(`/admin-panel/orders/allegro/create-label/${order.id}`);

    let returns: { AL1: unknown[] };
    try {
      const response = await fetch(
        `/api/allegro/returns?allegroOrderId=${order.allegroId}`,
      );
      if (!response.ok) throw new Error(String(response.status));
      returns = await response.json();
    } catch {
      router.push("/admin-auth/allegro-connect");
      return;
    }

    if (returns.AL1.length === 0) {
      openLabelForm();
      return;
    }
    openDialog({
      title: "Zamówienie ma zwroty",
      content: (
        <p>
          Do tego zamówienia został już zgłoszony zwrot. Czy na pewno chcesz
          wygenerować etykietę?
        </p>
      ),
      cancelText: "Anuluj tworzenie etykiety",
      hasCancelButton: true,
      onConfirm: openLabelForm,
      onCancel: () =>
        showToast("Etykieta nie została wygenerowana.", "default"),
    });
  };

  return (
    <div className="flex items-center gap-2 flex-col">
      {order.messageToSeller?.content && (
        <IconButton
          className={`${
            order.messageToSeller?.isRead ? "text-primary" : "text-destructive"
          } hover:text-primary`}
          onClick={() =>
            openDialog({
              title: "Wiadomość do sprzedawcy",
              content: <p>{order.messageToSeller?.content}</p>,
              onConfirm: async () => {
                await run(
                  markMessageReadAction({ orderId: order.id }),
                  "Błąd podczas oznaczania wiadomości",
                );
              },
              confirmText: "Ok",
            })
          }
        >
          <Mail className="size-4" />
        </IconButton>
      )}
      {order?.invoice?.required && (
        <IconButton
          className={`${
            order?.invoice?.isAdded ? "text-success" : "text-destructive"
          } hover:text-primary`}
          onClick={() =>
            openDialog({
              title: "Dodaj fakturę",
              content: <InvoiceInfo data={order.invoice} />,
              onConfirm: async () => {
                if (order.invoice?.isAdded) return;
                const saved = await run(
                  markInvoiceAddedAction({ orderId: order.id }),
                  "Błąd podczas dodawania faktury",
                );
                if (saved) showToast("Faktura została dodana", "success");
              },
              confirmText: order.invoice?.isAdded
                ? "Zamknij"
                : "Oznacz jako dodaną",
              cancelText: "Anuluj",
              hasCancelButton: true,
            })
          }
        >
          <FilePlus2Icon className="size-4" />
        </IconButton>
      )}
      {order.fulfillment?.status !== "NEW" &&
        order.fulfillment?.status !== "CANCELLED" && (
          <IconButton
            className={`${
              order?.shipment?.isCreated ? "text-success" : "text-destructive"
            } hover:text-primary`}
            onClick={() => {
              if (order?.shipment?.isCreated) {
                openDialog({
                  title: "Informacje o wysyłce",
                  content: (
                    <ShipmentsDialogContent
                      shipmentData={order?.shipment}
                      orderId={order.id}
                    />
                  ),
                });
                return;
              }

              createLabel();
            }}
          >
            <PackageIcon className="size-4" />
          </IconButton>
        )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Otwórz menu</span>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((action) => (
            <DropdownMenuItem
              key={action.name}
              onClick={() => action.onClick(order.id)}
            >
              {action.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function getOrdersColumns(
  actions: TableAction[],
): ColumnDef<StoredOrder>[] {
  return [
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
    {
      accessorKey: "number",
      header: "Numer",
      ...hiddenSearchColumn,
    },
    {
      accessorFn: (row) => row.buyer.firstName,
      id: "buyerFirstName",
      header: "Imię",
      ...hiddenSearchColumn,
    },
    {
      accessorFn: (row) => row.buyer.lastName,
      id: "buyerLastName",
      header: "Nazwisko",
      ...hiddenSearchColumn,
    },
    {
      accessorFn: (row) => row.buyer.phoneNumber,
      id: "buyerPhone",
      header: "Telefon",
      ...hiddenSearchColumn,
    },
    {
      accessorFn: (row) => row.buyer.login,
      id: "buyerLogin",
      header: "Login",
      ...hiddenSearchColumn,
    },
    {
      accessorFn: (row) =>
        row.lineItems.map((item) => item.offer.signature).join(" "),
      id: "signatures",
      header: "Sygnatury",
      ...hiddenSearchColumn,
    },
    {
      accessorKey: "salesChannel",
      id: "salesChannel",
      header: "Kanał",
      cell: () => null,
      enableSorting: false,
      enableColumnFilter: true,
      filterFn: "equalsString",
      size: 0,
      meta: { hidden: true },
    },
    {
      id: "orderInfo",
      header: "Podstawowe informacje",
      cell: ({ row }) => <OrderInfoDisplay order={row.original} />,
      enableSorting: false,
    },
    {
      id: "costInfo",
      header: "Koszty",
      cell: ({ row }) => <OrderCostDisplay order={row.original} />,
      enableSorting: false,
    },
    {
      accessorKey: "lineItems",
      header: "Produkty",
      cell: ({ row }) => (
        <OrderLineItemDisplay
          lineItems={row.getValue("lineItems")}
          refund={row.original.refund}
        />
      ),
      enableSorting: false,
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <OrderRowActions order={row.original} actions={actions} />
      ),
      enableSorting: false,
      enableHiding: false,
    },
  ];
}
