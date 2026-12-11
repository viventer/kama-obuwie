import {
  CreateShipmentData,
  ShipmentCreationCommandStatus,
  ShipmentDetails,
} from "@/firebase/schemas/shipmentsSchemas";
import {
  createAllegroShipment,
  getShipmentDetails,
  getShipmentLabel,
  getShipmentStatus,
} from "@/server-actions/allegro/shipmentManagement";
import { apiResponse, apiErrorResponse } from "@/server-actions/helpers";
import { adminStorage } from "@/firebase/firebaseAdmin";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const body: { data: CreateShipmentData; account: "AL1" } =
    await request.json();

  // Guard D-AL2-1: nigdy nie wysyłamy zamówienia AL2 do API Allegro.
  const requestedAccount: string = body.account;
  if (requestedAccount === "AL2") {
    return apiErrorResponse("Konto Allegro AL2 jest zamknięte", 400);
  }
  if (requestedAccount !== "AL1") {
    return apiErrorResponse("Nieprawidłowe konto Allegro.", 400);
  }

  let commandId: string | undefined;
  try {
    commandId = await createAllegroShipment(body.data, "AL1");
    if (!commandId) {
      throw new Error("Nie otrzymano identyfikatora komendy z API Allegro");
    }
  } catch (err: any) {
    console.error("Błąd podczas tworzenia przesyłki:", err);

    if (err.allegroErrors && err.status) {
      return apiErrorResponse(
        "Nie udało się utworzyć etykiety",
        err.status,
        err.allegroErrors,
        {
          step: "shipment_creation",
          originalMessage: err.message,
        },
      );
    }

    return apiErrorResponse("Nie udało się utworzyć etykiety", 500, null, {
      step: "shipment_creation",
      originalMessage: err.message,
    });
  }

  let shipmentStatusData: ShipmentCreationCommandStatus | undefined;
  const maxRetries = 5;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      shipmentStatusData = await getShipmentStatus(commandId, "AL1");

      if (!shipmentStatusData) {
        throw new Error();
      }

      if (shipmentStatusData.status !== "IN_PROGRESS") {
        break;
      }

      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    } catch (err: any) {
      console.error(`Błąd przy próbie ${attempt}:`, err);
      if (attempt === maxRetries) {
        return apiErrorResponse(
          "Nie udało się pobrać statusu przesyłki po wszystkich próbach",
          500,
          null,
          {
            step: "shipment_status_check",
            attempt: attempt,
            commandId: commandId,
            originalMessage: err.message,
          },
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  if (!shipmentStatusData) {
    return apiErrorResponse(
      "Nie udało się pobrać statusu przesyłki",
      500,
      null,
      {
        step: "shipment_status_check",
        commandId: commandId,
      },
    );
  }

  if (shipmentStatusData.status === "ERROR") {
    return apiErrorResponse(
      "Wystąpił błąd podczas tworzenia przesyłki",
      400,
      shipmentStatusData.errors,
      {
        step: "shipment_creation_failed",
        commandId: commandId,
        shipmentStatus: shipmentStatusData.status,
      },
    );
  }

  let shipmentDetails: ShipmentDetails | undefined;
  try {
    shipmentDetails = await getShipmentDetails(
      shipmentStatusData.shipmentId,
      "AL1",
    );
    if (!shipmentDetails) {
      throw new Error("Nie udało się pobrać szczegółów przesyłki.");
    }
  } catch (err: any) {
    console.error("Błąd podczas pobierania szczegółów przesyłki:", err);
    return apiErrorResponse(
      "Nie udało się pobrać szczegółów przesyłki",
      500,
      null,
      {
        step: "shipment_details",
        shipmentId: shipmentStatusData.shipmentId,
        originalMessage: err.message,
      },
    );
  }

  let label: Buffer | undefined;
  try {
    label = await getShipmentLabel(shipmentStatusData.shipmentId, "AL1");
    if (!label || label.length === 0) {
      throw new Error("Pusta etykieta");
    }
  } catch (err: any) {
    console.error("Błąd pobierania etykiety:", err);
    return apiErrorResponse(
      "Nie udało się pobrać etykiety przesyłki",
      500,
      null,
      {
        step: "label_download",
        shipmentId: shipmentStatusData.shipmentId,
        originalMessage: err.message,
      },
    );
  }

  // Zapisz w Firebase Storage i zwróć informacje o pliku
  const bucket = adminStorage.bucket();
  const filename = `labels/${body.data.referenceNumber}_${Date.now()}.pdf`;
  const file = bucket.file(filename);

  try {
    // Zapisz plik do Firebase Storage
    await file.save(label, {
      metadata: {
        contentType: "application/pdf",
        metadata: {
          orderNumber: body.data.referenceNumber,
          shipmentId: shipmentStatusData.shipmentId,
          createdAt: new Date().toISOString(),
        },
      },
    });

    // Wygeneruj signed URL do pobrania
    const [signedUrl] = await file.getSignedUrl({
      action: "read",
      expires: Date.now() + 1000 * 60 * 60 * 24, // 24 godziny
    });

    const returnData = {
      downloadUrl: signedUrl,
      storagePath: filename,
      shipmentId: shipmentDetails.id,
      parcelNumber: shipmentDetails.packages[0].waybill,
      isPickupAvailable: shipmentDetails.pickupAvailable,
    };

    // Zwróć informacje o pliku w JSON
    return apiResponse(
      "Etykieta została utworzona i zapisana pomyślnie.",
      200,
      returnData,
    );
  } catch (err: any) {
    console.error("Błąd podczas zapisywania etykiety:", err);
    return apiErrorResponse("Nie udało się zapisać etykiety", 500, null, {
      step: "file_storage",
      filename: filename,
      originalMessage: err.message,
    });
  }
}
