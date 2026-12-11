import { useRouter } from "next/navigation";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { useToast } from "@/hooks/useToast";
import { TableAction } from "@/lib/dataTableColumns";
import {
  changeOrderStatusAction,
  getOrderAction,
  getRefundDocumentUrlAction,
} from "../actions";
import type {
  ChangeOrderStatus,
  ChangeOrderStatusResult,
  OrderPhase,
} from "../schemas";
import { useRunAction } from "./useRunAction";

export type OrderActions = {
  [key in OrderPhase]: TableAction[];
};

const WARNINGS: Record<ChangeOrderStatusResult["warnings"][number], string> = {
  email: "e-mail do klienta nie został wysłany.",
  allegro: "Allegro nie dostało nowego statusu. Zmień go w panelu Allegro.",
};

export const useOrderActions = (orderPhase: OrderPhase) => {
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();
  const router = useRouter();
  const run = useRunAction();

  const createLabelRedirect = (isFromAllegro: boolean, orderId: string) => {
    const createLabelUrl = isFromAllegro
      ? `/admin-panel/orders/allegro/create-label/${orderId}`
      : `/admin-panel/orders/create-label/${orderId}`;

    router.push(createLabelUrl);
  };

  const openRefund = (
    order: ChangeOrderStatusResult["order"],
    noPaymentToast: "default" | "error",
  ) => {
    if (order.salesChannel === "AL2") {
      showToast(
        "Konto Allegro AL2 jest zamknięte. Nie można zwrócić wpłaty.",
        "error",
      );
      return;
    }
    if (
      !order.allegroPayment?.paidAmount ||
      !order.allegroPayment.id ||
      (order.refund?.type && order.refund.type !== "NONE")
    ) {
      showToast("Brak wpłaty do zwrotu", noPaymentToast);
      return;
    }
    router.push(`/admin-panel/orders/allegro/send-refund/${order.id}`);
  };

  /** True when the status was saved, also when the e-mail or Allegro failed. The action refreshes the table. */
  const changeStatus = async (
    id: string | undefined,
    status: ChangeOrderStatus["status"],
  ): Promise<boolean> => {
    const result = await run(
      changeOrderStatusAction({ orderId: id ?? "", status }),
      "Błąd podczas zmiany statusu zamówienia",
    );
    if (!result) return false;

    const { order, warnings } = result.data;
    for (const warning of warnings) {
      showToast(`Status został zapisany, ale ${WARNINGS[warning]}`, "error");
    }
    if (order.salesChannel === "AL2" && order.allegroId) {
      // D-AL2-1: zamówienia AL2 nie są wysyłane do API Allegro.
      showToast(
        "Konto Allegro AL2 jest zamknięte. Status zmieniono tylko w aplikacji.",
        "error",
      );
      // Bez przekierowania do etykiety/zwrotu.
      return true;
    }
    if (status === "PROCESSING" && !order.shipment?.isCreated) {
      createLabelRedirect(
        order.salesChannel === "AL1" && Boolean(order.allegroId),
        order.id,
      );
    } else if (status === "CANCELLED") {
      // A cancelled cash-on-delivery order has no payment to return.
      if (order.allegroPayment?.type === "CASH_ON_DELIVERY") {
        showToast("Brak wpłaty do zwrotu", "default");
      } else {
        openRefund(order, "default");
      }
    }

    if (warnings.length === 0) {
      showToast("Status zamówienia został zaktualizowany", "success");
    }
    return true;
  };

  const refundAction: TableAction = {
    name: "Zwróć wpłatę",
    onClick: async (id) => {
      const result = await run(
        getOrderAction({ orderId: id ?? "" }),
        "Błąd podczas pobierania zamówienia",
      );
      if (result) openRefund(result.data, "error");
    },
  };

  const cancelOrderAction: TableAction = {
    name: "Odrzuć",
    onClick: async (id) => {
      await changeStatus(id, "CANCELLED");
    },
  };

  const downloadRefundDocumentAction: TableAction = {
    name: "Potwierdzenie zwrotu wpłaty",
    onClick: async (id) => {
      startLoading();
      const result = await run(
        getRefundDocumentUrlAction({ orderId: id ?? "" }),
        "Nie udało się pobrać potwierdzenia zwrotu wpłaty",
      );
      stopLoading();
      if (!result) return;
      if (!result.data) {
        showToast("Brak potwierdzenia zwrotu wpłaty.", "error");
        return;
      }
      window.open(result.data, "_blank");
    },
  };

  const downloadShippingLabelAction: TableAction = {
    name: "Pobierz etykietę przesyłki",
    onClick: async (id) => {
      startLoading();
      try {
        const response = await fetch(
          `/api/orders/shipment-management/label/${id}`,
        );
        const { url, error }: { url?: string; error?: string } =
          await response.json();
        if (url) {
          window.open(url, "_blank");
          showToast("Etykieta przesyłki została otwarta", "success");
        } else {
          showToast(
            error || "Nie udało się pobrać etykiety przesyłki",
            "error",
          );
        }
      } catch {
        showToast("Wystąpił błąd podczas pobierania etykiety", "error");
      } finally {
        stopLoading();
      }
    },
  };

  const newActions: TableAction[] = [
    {
      name: "Zatwierdź",
      onClick: async (id) => {
        if (!(await changeStatus(id, "PROCESSING"))) return;
        showToast("Zamówienie zatwierdzone", "success");
      },
    },
    cancelOrderAction,
    refundAction,
    downloadRefundDocumentAction,
  ];

  const processingActions: TableAction[] = [
    {
      name: "Oznacz jako gotowe do wysyłki",
      onClick: async (id) => {
        const result = await run(
          getOrderAction({ orderId: id ?? "" }),
          "Błąd podczas pobierania zamówienia",
        );
        if (!result) return;
        const { data } = result;
        if (!data.invoice?.isAdded && data.invoice?.required) {
          showToast(
            "Aby przenieść zamówienie do kolejnego etapu, dodaj fakturę.",
            "error",
          );
          return;
        }
        if (!data.shipment?.isCreated) {
          showToast(
            "Aby przenieść zamówienie do kolejnego etapu, utwórz przesyłkę.",
            "error",
          );
          return;
        }
        if (!(await changeStatus(id, "READY_FOR_SHIPMENT"))) return;
        showToast(
          "Zamówienie zostało przeniesione do kolejnego etapu.",
          "success",
        );
      },
    },
    downloadShippingLabelAction,
    cancelOrderAction,
    refundAction,
    downloadRefundDocumentAction,
  ];

  const readyForShipmentActions: TableAction[] = [
    {
      name: "Oznacz jako wysłane",
      onClick: async (id) => {
        if (!(await changeStatus(id, "SENT"))) return;
        showToast(
          "Zamówienie zostało przeniesione do kolejnego etapu.",
          "success",
        );
      },
    },
    {
      name: "Cofnij do realizacji",
      onClick: async (id) => {
        if (!(await changeStatus(id, "PROCESSING"))) return;
        showToast(
          "Zamówienie zostało cofnięte do poprzedniego etapu.",
          "success",
        );
      },
    },
    downloadShippingLabelAction,
    cancelOrderAction,
    refundAction,
    downloadRefundDocumentAction,
  ];

  const sentActions: TableAction[] = [
    {
      name: "Cofnij do gotowe do wysyłki",
      onClick: async (id) => {
        if (!(await changeStatus(id, "READY_FOR_SHIPMENT"))) return;
        showToast("Etap realizacji zamówienia został cofnięty.", "success");
      },
    },
  ];

  const cancelledActions: TableAction[] = [
    {
      name: "Przenieś do realizacji",
      onClick: async (id) => {
        // sprawdź czy wszystkie środki zostały zwrócone, jeśli tak - nie przenoś do realizacji
        if (!(await changeStatus(id, "PROCESSING"))) return;
        showToast("Zamówienie zostało przeniesione do realizacji.", "success");
      },
    },

    refundAction,
    downloadRefundDocumentAction,
  ];

  const actions: OrderActions = {
    unpaid: [],
    new: newActions,
    processing: processingActions,
    ready_for_shipment: readyForShipmentActions,
    sent: sentActions,
    cancelled: cancelledActions,
  };

  return actions[orderPhase];
};
