import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";
import type { ShipmentResult } from "../schemas";

/** Awaits a new shipment, opens its label and tells the user what failed. Null when there is no shipment. */
export function useCreateShipment() {
  const { showToast } = useToast();
  const run = useRunAction({
    loading: true,
    noResponse:
      "Brak odpowiedzi serwera. Sprawdź listę zamówień, zanim utworzysz kolejną przesyłkę.",
  });

  return async (
    creation: Promise<ActionResult<ShipmentResult>>,
  ): Promise<ShipmentResult | null> => {
    const result = await run(creation);
    if (!result) return null;

    const { warnings, labelUrl, labelPath } = result.data;
    if (labelUrl) window.open(labelUrl, "_blank");
    for (const warning of warnings) showToast(warning, "error");
    if (warnings.length === 0) {
      showToast(
        `Etykieta została pomyślnie utworzona i zapisana w chmurze (${labelPath})`,
        "success",
      );
    }
    return result.data;
  };
}
