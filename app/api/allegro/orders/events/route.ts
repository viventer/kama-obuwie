import { getAllegroOrderEvents } from "@/server-actions/allegro/orders";
import { apiResponse, apiErrorResponse } from "@/server-actions/helpers";
import { guardRoute } from "@/server-actions/auth/session";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const data = await getAllegroOrderEvents();
    if (!data || !data.AL1 || !data.AL2) {
      return apiResponse("Nie znaleziono zdarzeń zamówień.", 204);
    }

    return apiResponse("Zdarzenia zamówień zostały pobrane.", 200, data);
  } catch (err: any) {
    console.error("Błąd podczas pobierania zdarzeń zamówień:", err);

    if (err.allegroErrors && err.status) {
      return apiErrorResponse(
        "Nie udało się pobrać zdarzeń zamówień",
        err.status,
        err.allegroErrors,
        {
          step: "order_events_fetch",
          originalMessage: err.message,
        }
      );
    }

    return apiErrorResponse(
      "Nie udało się pobrać zdarzeń zamówień",
      500,
      null,
      {
        step: "order_events_fetch",
        originalMessage: err.message,
      }
    );
  }
}
