import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";
import type { RefundResult } from "../schemas";

/** Awaits a refund, shows its result and opens the confirmation. True when the refund was saved. */
export function useRefundResult() {
  const { showToast } = useToast();
  const run = useRunAction({
    loading: true,
    noResponse:
      "Brak odpowiedzi serwera. Odśwież stronę i sprawdź, czy zamówienie ma zapisany zwrot.",
  });

  return async (
    refund: Promise<ActionResult<RefundResult>>,
  ): Promise<boolean> => {
    const result = await run(refund);
    if (!result) return false;

    const { warnings, documentUrl } = result.data;
    for (const warning of warnings) showToast(warning, "error");
    if (documentUrl) {
      window.open(documentUrl, "_blank");
      showToast("Dokument zwrotu wpłaty został wygenerowany.", "success");
    }
    return true;
  };
}
