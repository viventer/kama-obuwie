import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";
import type { RefundResult } from "../schemas";

const WARNINGS: Record<RefundResult["warnings"][number], string> = {
  allegroStatus:
    "Allegro nie dostało statusu „anulowane”. Zmień go w panelu Allegro.",
  stock:
    "stan magazynowy nie zmienił się wszędzie (sklep, Allegro lub Google). Sprawdź go w ofercie.",
  document:
    "potwierdzenie nie powstało. Pobierz je z menu zamówienia („Potwierdzenie zwrotu wpłaty”).",
};

/** Runs a refund action, shows its result and opens the confirmation. True when the refund was saved. */
export function useRefundResult() {
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();

  return async (
    refund: () => Promise<ActionResult<RefundResult>>,
  ): Promise<boolean> => {
    startLoading();
    const result = await refund().catch(() => null);
    stopLoading();

    if (!result) {
      showToast(
        "Brak odpowiedzi serwera. Odśwież stronę i sprawdź, czy zamówienie ma zapisany zwrot.",
        "error",
      );
      return false;
    }
    if (!result.ok) {
      showToast(result.error.message, "error");
      return false;
    }

    const { warnings, documentUrl } = result.data;
    for (const warning of warnings) {
      showToast(`Zwrot został zapisany, ale ${WARNINGS[warning]}`, "error");
    }
    if (documentUrl) {
      window.open(documentUrl, "_blank");
      showToast("Dokument zwrotu wpłaty został wygenerowany.", "success");
    }
    return true;
  };
}
