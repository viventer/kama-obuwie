import type { ShipmentResult, ShipmentWarning } from "../schemas";

type ShowToast = (message: string, variant: "success" | "error") => void;

const WARNINGS: Record<ShipmentWarning, (result: ShipmentResult) => string> = {
  label: () =>
    "Przesyłka została utworzona i zapisana w zamówieniu, ale nie udało się pobrać etykiety. Pobierz ją z listy zamówień („Pobierz etykietę przesyłki”). Nie twórz drugiej przesyłki.",
  order: ({ parcelNumber }) =>
    `Przesyłka została utworzona (numer ${parcelNumber}), ale nie udało się zapisać jej w zamówieniu. Nie twórz drugiej przesyłki.`,
};

/** Opens the label and tells the user what failed after the shipment was created. */
export function reportShipment(
  result: ShipmentResult,
  showToast: ShowToast,
): void {
  if (result.labelUrl) window.open(result.labelUrl, "_blank");
  for (const warning of result.warnings) {
    showToast(WARNINGS[warning](result), "error");
  }
  if (result.warnings.length === 0) {
    showToast(
      `Etykieta została pomyślnie utworzona i zapisana w chmurze (${result.labelPath})`,
      "success",
    );
  }
}

export const NO_RESPONSE =
  "Brak odpowiedzi serwera. Sprawdź listę zamówień, zanim utworzysz kolejną przesyłkę.";
