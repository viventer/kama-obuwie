import axios from "axios";
import { useRouter } from "next/navigation";
import { useFullPageLoading } from "@/components/adminPanel/global/FullPageLoader";
import { OrderPhase } from "@/firebase/schemas/ordersSchemas";
import { useToast } from "@/hooks/useToast";
import { TableAction } from "@/lib/dataTableColumns";
import { changeOrderStatusAction } from "@/modules/orders/actions";
import type {
  ChangeOrderStatus,
  ChangeOrderStatusResult,
} from "@/modules/orders/schemas";
import { getImageUrl } from "@/server-actions/files/files";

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

  const createLabelRedirect = (isFromAllegro: boolean, orderId: string) => {
    const createLabelUrl = isFromAllegro
      ? `/admin-panel/orders/allegro/create-label/${orderId}`
      : `/admin-panel/orders/create-label/${orderId}`;

    router.push(createLabelUrl);
  };

  const sendRefundRedirect = (order: ChangeOrderStatusResult["order"]) => {
    if (order.salesChannel === "AL2") {
      showToast(
        "Konto Allegro AL2 jest zamknięte. Nie można zwrócić wpłaty.",
        "error",
      );
      return;
    }
    if (
      !order.allegroPayment?.paidAmount ||
      !order.allegroPayment?.id ||
      (order?.refund?.type && order.refund.type !== "NONE") ||
      order.allegroPayment.type === "CASH_ON_DELIVERY"
    ) {
      showToast("Brak wpłaty do zwrotu", "default");
      return;
    }
    router.push(`/admin-panel/orders/allegro/send-refund/${order.id}`);
  };

  /** True when the status was saved, also when the e-mail or Allegro failed. The action refreshes the table. */
  const changeStatus = async (
    id: string | undefined,
    status: ChangeOrderStatus["status"],
  ): Promise<boolean> => {
    const result = await changeOrderStatusAction({
      orderId: id ?? "",
      status,
    }).catch(() => null);
    if (!result) {
      showToast(
        "Brak odpowiedzi serwera. Odśwież stronę i sprawdź status zamówienia.",
        "error",
      );
      return false;
    }
    if (!result.ok) {
      const { code, message } = result.error;
      showToast(
        `Błąd podczas zmiany statusu zamówienia: ${message} (${code})`,
        "error",
      );
      return false;
    }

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
      sendRefundRedirect(order);
    }

    if (warnings.length === 0) {
      showToast("Status zamówienia został zaktualizowany", "success");
    }
    return true;
  };

  const refundAction: TableAction = {
    name: "Zwróć wpłatę",
    onClick: async (id) => {
      const { data } = await axios.get(`/api/orders/${id}`);
      if (data.salesChannel === "AL2") {
        showToast(
          "Konto Allegro AL2 jest zamknięte. Nie można zwrócić wpłaty.",
          "error",
        );
        return;
      }
      if (
        !data.allegroPayment?.paidAmount ||
        !data.allegroPayment?.id ||
        (data?.refund?.type && data.refund.type !== "NONE")
      ) {
        showToast("Brak wpłaty do zwrotu", "error");
        return;
      }

      router.push(`/admin-panel/orders/allegro/send-refund/${id}`);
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
      const order = await axios.get(`/api/orders/${id}`);
      const filePath = order.data.refund?.refundDocument?.filePath;
      if (!filePath) {
        showToast("Brak potwierdzenia zwrotu wpłaty.", "error");
        stopLoading();
        return;
      }
      const url = await getImageUrl(filePath);
      if (!url) {
        showToast("Nie udało się pobrać potwierdzenia zwrotu wpłaty.", "error");
        stopLoading();
        return;
      }

      window.open(url, "_blank");

      stopLoading();
      router.refresh();
    },
  };

  const downloadShippingLabelAction: TableAction = {
    name: "Pobierz etykietę przesyłki",
    onClick: async (id) => {
      startLoading();
      try {
        const response = await axios.get(
          `/api/orders/shipment-management/label/${id}`,
        );

        if (response.data.url) {
          window.open(response.data.url, "_blank");
          showToast("Etykieta przesyłki została otwarta", "success");
        } else {
          showToast("Nie udało się pobrać etykiety przesyłki", "error");
        }
      } catch (error: any) {
        const errorMessage =
          error.response?.data?.error ||
          "Wystąpił błąd podczas pobierania etykiety";
        showToast(errorMessage, "error");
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
        const { data } = await axios.get(`/api/orders/${id}`);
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
