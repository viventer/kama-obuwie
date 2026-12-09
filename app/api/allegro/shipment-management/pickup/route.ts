import { NextRequest } from "next/server";
import {
  requestPickup,
  getCreatePickupStatus,
} from "@/server-actions/allegro/shipmentManagement";
import { PickupCreationCommandStatus } from "@/firebase/schemas/shipmentsSchemas";
import { apiResponse, apiErrorResponse } from "@/server-actions/helpers";
import { guardRoute } from "@/server-actions/auth/session";

export type PickupRequestBody = {
  shipmentId: string;
  pickupDateProposalId: string;
  // RequestPickupForm (poza zakresem A2) nadal wysyła AllegroSalesChannel; AL2 odrzuca guard poniżej.
  salesChannel: "AL1" | "AL2";
  orderId: string;
};

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const body: PickupRequestBody = await request.json();

  // Guard D-AL2-1: nigdy nie wysyłamy zamówienia AL2 do API Allegro.
  const salesChannel: string = body.salesChannel;
  if (salesChannel === "AL2") {
    return apiErrorResponse("Konto Allegro AL2 jest zamknięte", 400);
  }
  if (salesChannel !== "AL1") {
    return apiErrorResponse("Nieprawidłowe konto Allegro.", 400);
  }

  let commandId: string | undefined;
  try {
    commandId = await requestPickup(
      body.shipmentId,
      body.pickupDateProposalId,
      "AL1"
    );
    if (!commandId) {
      throw new Error("Nie otrzymano identyfikatora komendy z API Allegro");
    }
  } catch (err: any) {
    console.error("Błąd podczas zamawiania podjazdu:", err);

    // Sprawdź czy to błąd z Allegro z dodatkowymi informacjami
    if (err.allegroErrors && err.status) {
      return apiErrorResponse(
        "Nie udało się zamówić podjazdu kuriera",
        err.status,
        err.allegroErrors,
        {
          step: "pickup_request",
          originalMessage: err.message,
        }
      );
    }

    return apiErrorResponse(
      "Nie udało się zamówić podjazdu kuriera",
      500,
      null,
      {
        step: "pickup_request",
        originalMessage: err.message,
      }
    );
  }

  let pickupStatusData: PickupCreationCommandStatus | undefined;
  const maxRetries = 5;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      pickupStatusData = await getCreatePickupStatus(
        commandId,
        "AL1"
      );

      if (!pickupStatusData) {
        throw new Error();
      }

      // Jeśli status nie jest IN_PROGRESS, przerywamy pętlę
      if (pickupStatusData.status !== "IN_PROGRESS") {
        break;
      }

      // Jeśli to nie jest ostatnia próba i status to IN_PROGRESS, czekamy 3 sekundy
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    } catch (err: any) {
      console.error(`Błąd przy próbie ${attempt}:`, err);
      if (attempt === maxRetries) {
        return apiErrorResponse(
          "Nie udało się pobrać statusu zamówienia podjazdu po wszystkich próbach",
          500,
          null,
          {
            step: "pickup_status_check",
            attempt: attempt,
            commandId: commandId,
            originalMessage: err.message,
          }
        );
      }
      // Jeśli nie jest to ostatnia próba, czekamy i próbujemy ponownie
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  if (!pickupStatusData) {
    return apiErrorResponse(
      "Nie udało się pobrać statusu zamówienia podjazdu",
      500,
      null,
      {
        step: "pickup_status_check",
        commandId: commandId,
      }
    );
  }

  if (pickupStatusData.status === "ERROR") {
    return apiErrorResponse(
      "Wystąpił błąd podczas zamawiania podjazdu kuriera",
      400,
      pickupStatusData.errors,
      {
        step: "pickup_creation_failed",
        commandId: commandId,
        pickupStatus: pickupStatusData.status,
      }
    );
  }

  // Zwróć odpowiedź 200 bez żadnych danych
  return apiResponse("Podjazd kuriera został zamówiony pomyślnie.", 200);
}
