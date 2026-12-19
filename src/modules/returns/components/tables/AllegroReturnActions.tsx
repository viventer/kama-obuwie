"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/admin/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/admin/ui/tooltip";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { formatZloty } from "@/lib/money";
import {
  createReturnFormAction,
  recordTransferRefundAction,
} from "@/modules/returns/actions";
import { useRefundResult } from "@/modules/returns/hooks/useRefundResult";
import { REFUND_REFUSALS } from "@/modules/returns/refund-method";
import type { ReturnRow } from "@/modules/returns/schemas";
import RefundTransferDetails from "../RefundTransferDetails";

const ORDER_MISSING = "Aplikacja nie ma zamówienia z tego zwrotu.";

type AllegroRow = Extract<ReturnRow, { source: "ALLEGRO" }>;

/**
 * What an Allegro return can do, as before the common table: the document of withdrawal and "Zwróć wpłatę". The
 * payment goes through Allegro Finanse in its own form, and for cash on delivery it is a transfer written down here.
 */
export default function AllegroReturnActions({ row }: { row: AllegroRow }) {
  const { allegroReturn, status } = row;
  const { order, items, refund } = allegroReturn;
  const router = useRouter();
  const { openDialog } = useDialogWindow();
  const { showToast } = useToast();
  const run = useRunAction({
    loading: true,
    noResponse: "Nie udało się wygenerować formularza zwrotu",
  });
  const handleRefund = useRefundResult();

  const downloadDocument = async () => {
    if (!order) {
      showToast(ORDER_MISSING, "error");
      return;
    }
    const result = await run(
      createReturnFormAction({ orderId: order.id, items }),
    );
    if (!result) return;
    window.open(result.data, "_blank");
    showToast("Dokument zostanie pobrany", "success");
  };

  const refundPayment = () => {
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
      content: (
        <div className="grid gap-2">
          <RefundTransferDetails accountData={refund?.bankAccount} />
          <p>Kwota: {formatZloty(row.amount / 100)}</p>
        </div>
      ),
      description: REFUND_REFUSALS.TRANSFER,
      confirmText: "Wpłata została zwrócona",
      cancelText: "Anuluj",
      hasCancelButton: true,
      onConfirm: () =>
        handleRefund(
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

  return (
    <div className="flex items-center justify-end gap-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Pobierz dokument"
            onClick={downloadDocument}
          >
            <Download aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Pobierz dokument</TooltipContent>
      </Tooltip>
      {/* The payment of a refunded order is back already: the button would only say so. */}
      {order?.refundMethod !== "REFUNDED" && (
        <Button
          type="button"
          variant={status === "DELIVERED" ? "important" : "default"}
          onClick={refundPayment}
        >
          Zwróć wpłatę
        </Button>
      )}
    </div>
  );
}
