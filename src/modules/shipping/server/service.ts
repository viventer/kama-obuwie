import "server-only";

import {
  AllegroError,
  allegroRequest,
  allegroRequestFile,
} from "@/integrations/allegro/client";
import { formatAllegroError } from "@/integrations/allegro/errorHandlers";
import {
  InpostError,
  inpostRequest,
  inpostRequestFile,
} from "@/integrations/inpost/client";
import type { InpostShipment } from "@/integrations/inpost/types";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import type { StoredOrder } from "@/modules/orders/schemas";
import { requireOrder } from "@/modules/orders/server/queries";
import { saveShipment } from "@/modules/orders/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getInpostEnv } from "@/server/env";
import { AppError, logError } from "@/server/errors";
import {
  type CreateAllegroShipmentInput,
  type CreatedShipment,
  CreatedShipmentSchema,
  type CreateInpostShipmentInput,
  type PickupCreationCommandStatus,
  type RequestPickupInput,
  type RequestPickupResult,
  type ShipmentCreationCommandStatus,
  type ShipmentResult,
} from "../schemas";
import { saveLabel, signedLabelUrl } from "./labels";
import { buildAllegroShipment, buildInpostShipment } from "./payloads";
import { getAllegroDeliveryService } from "./queries";

/** The `carrier` saved for a shipment made directly in InPost. Allegro shipments save the Allegro `carrierId`. */
const INPOST_CARRIER = "Inpost";
const HOUR_MS = 60 * 60 * 1000;

type PaidShipment = {
  shipmentId: string;
  parcelNumber: string;
  carrier: string | undefined;
  /** File name stem of the stored label. */
  labelName: string;
  labelMetadata: Record<string, string>;
  isPickupOrdered: boolean;
  isPickupAvailable: boolean;
};

/**
 * Creates a shipment in InPost (it costs money), waits until InPost confirms it, stores the PDF label and saves the
 * shipment on the order. A step after the confirmation that fails does not lose the shipment: what exists is saved and
 * the failure comes back as a warning.
 */
export async function createInpostShipment(
  actor: Actor,
  input: CreateInpostShipmentInput,
): Promise<ShipmentResult> {
  authorize(actor, "panel.access");
  const { orderId } = input;
  const order = await requireOrder(actor, orderId);
  const body = buildInpostShipment(order, input);

  let created: InpostShipment;
  try {
    created = await inpostRequest<InpostShipment>({
      method: "POST",
      path: `/v1/organizations/${getInpostEnv().NEXT_PUBLIC_INPOST_ORGANIZATION_ID}/shipments`,
      body,
      errorMessage: "Błąd podczas tworzenia przesyłki InPost",
    });
  } catch (error) {
    throw mayHaveBeenCreated(error, "InPost");
  }

  const confirmed = await confirmInpostShipment(created.id);
  const shipmentId = String(created.id);
  return finishShipment(actor, "createInpostShipment", orderId, order, {
    shipmentId,
    parcelNumber: confirmed.tracking_number,
    carrier: INPOST_CARRIER,
    labelName: shipmentId,
    labelMetadata: { shipmentId },
    isPickupOrdered: true,
    isPickupAvailable: false,
  });
}

/** Same sequence as `createInpostShipment`, for a shipment made through Allegro Wysyłam (AL1 orders only). */
export async function createAllegroShipment(
  actor: Actor,
  input: CreateAllegroShipmentInput,
): Promise<ShipmentResult> {
  authorize(actor, "panel.access");
  const { orderId } = input;
  const order = await requireOrder(actor, orderId);
  assertAllegroOrder(order);
  const methodId = order.delivery?.allegroMethod?.id;
  const service =
    methodId && (await getAllegroDeliveryService(actor, methodId));
  if (!service) {
    throw new AppError(
      "INVALID",
      "Allegro Wysyłam nie obsługuje metody dostawy tego zamówienia.",
    );
  }
  const data = buildAllegroShipment(order, service, input);
  const { carrierId } = service;

  let commandId: string;
  try {
    ({ commandId } = await allegroRequest<{ commandId: string }>({
      method: "POST",
      path: "/shipment-management/shipments/create-commands",
      body: { input: data },
      errorMessage: "Błąd podczas tworzenia przesyłki Allegro",
    }));
  } catch (error) {
    throw mayHaveBeenCreated(error, "Allegro Wysyłam");
  }
  if (!commandId) {
    throw new AppError(
      "EXTERNAL",
      "Nie otrzymano identyfikatora komendy z API Allegro",
    );
  }

  const shipmentId = await waitForAllegroShipment(commandId);
  const created = await readCreatedAllegroShipment(shipmentId);

  const reference = input.reference || shipmentId;
  return finishShipment(actor, "createAllegroShipment", orderId, order, {
    shipmentId,
    parcelNumber: created.packages[0].waybill,
    carrier: carrierId,
    labelName: reference,
    labelMetadata: { orderNumber: reference, shipmentId },
    isPickupOrdered:
      carrierId === "INPOST" || order.shipment?.isPickupOrdered || false,
    isPickupAvailable: created.pickupAvailable ?? false,
  });
}

/** Orders a courier pickup in Allegro Wysyłam and saves the date on the order. */
export async function requestPickup(
  actor: Actor,
  { orderId, shipmentId, pickupDateProposalId, pickupDate }: RequestPickupInput,
): Promise<RequestPickupResult> {
  authorize(actor, "panel.access");
  const order = await requireOrder(actor, orderId);
  assertAllegroOrder(order);
  const { shipment } = order;
  if (!shipment) throw new AppError("INVALID", "Zamówienie nie ma przesyłki.");

  const { commandId } = await allegroRequest<{ commandId: string }>({
    method: "POST",
    path: "/shipment-management/pickups/create-commands",
    body: { input: { shipmentIds: [shipmentId], pickupDateProposalId } },
    errorMessage: "Błąd podczas zamawiania podjazdu",
  });
  if (!commandId) {
    throw new AppError(
      "EXTERNAL",
      "Nie otrzymano identyfikatora komendy z API Allegro",
    );
  }

  const status = await waitWhile(
    () =>
      allegroRequest<PickupCreationCommandStatus>({
        path: `/shipment-management/pickups/create-commands/${commandId}`,
        errorMessage: "Błąd podczas pobierania statusu podjazdu",
      }),
    ({ status }) => status === "IN_PROGRESS",
    3000,
  );
  if (status.status === "ERROR") {
    throw new AllegroError(
      formatAllegroError(
        "Wystąpił błąd podczas zamawiania podjazdu kuriera",
        status.errors,
      ),
      400,
      status.errors,
    );
  }

  const warnings: string[] = [];
  if (status.status === "IN_PROGRESS") {
    warnings.push(
      "Allegro nie potwierdziło jeszcze podjazdu. Sprawdź w Allegro Wysyłam, czy został zamówiony.",
    );
  }
  try {
    await saveShipment(actor, orderId, {
      ...shipment,
      ...(pickupDate && { pickupDate }),
      isPickupOrdered: true,
    });
  } catch (error) {
    logError("shipping.requestPickup.order", error, orderId);
    warnings.push(
      "Podjazd został zamówiony, ale nie udało się zapisać tego w zamówieniu.",
    );
  }
  return { warnings };
}

/**
 * A link to the label of the order's latest shipment. When a label failed to save after the shipment was paid for, it
 * is fetched and stored now.
 */
export async function getLabelUrl(
  actor: Actor,
  orderId: string,
): Promise<string> {
  authorize(actor, "panel.access");
  const order = await requireOrder(actor, orderId);

  const path =
    order.shipment?.labelFilePath ?? (await restoreLabel(actor, order));
  const url = await signedLabelUrl(path, HOUR_MS);
  if (!url) {
    throw new AppError(
      "EXTERNAL",
      "Nie udało się wygenerować linku do etykiety",
    );
  }
  return url;
}

async function restoreLabel(actor: Actor, order: StoredOrder): Promise<string> {
  const { shipment } = order;
  const parcelNumber = shipment?.parcelNumbers.at(-1);
  const shipmentId = parcelNumber && shipment?.shipmentIds[parcelNumber];
  const canFetch =
    shipment?.carrier === INPOST_CARRIER || order.salesChannel === "AL1";
  if (!shipment || !shipmentId || !canFetch) {
    throw new AppError(
      "NOT_FOUND",
      "Etykieta przesyłki nie została jeszcze utworzona",
    );
  }

  const labelFilePath = await saveLabel(
    await fetchLabel(shipment.carrier, shipmentId),
    shipmentId,
    { shipmentId },
  );
  await saveShipment(actor, order.id, {
    ...shipment,
    labelFilePath,
    updatedAt: getCurrentDateTimeInPoland(),
  }).catch((error) => logError("shipping.getLabelUrl.order", error, order.id));
  return labelFilePath;
}

/** The AL2 account is closed: its orders never reach the Allegro API. */
function assertAllegroOrder({ salesChannel }: StoredOrder): void {
  if (salesChannel === "AL2") {
    throw new AppError("INVALID", "Konto Allegro AL2 jest zamknięte");
  }
  if (salesChannel !== "AL1") {
    throw new AppError("INVALID", "Nieprawidłowe konto Allegro.");
  }
}

/** A creation request without an answer may still have made (and charged for) the shipment. */
function mayHaveBeenCreated(error: unknown, service: string): unknown {
  if (
    (error instanceof InpostError || error instanceof AllegroError) &&
    error.status === 0
  ) {
    return new AppError(
      "EXTERNAL",
      `${error.message}. Sprawdź w ${service}, czy przesyłka nie powstała, zanim spróbujesz ponownie.`,
    );
  }
  return error;
}

async function confirmInpostShipment(
  id: number,
): Promise<InpostShipment & { tracking_number: string }> {
  const stuck = (reason: string) =>
    new AppError(
      "EXTERNAL",
      `Przesyłka InPost nr ${id} ${reason}. Sprawdź ją w panelu InPost, zanim utworzysz kolejną.`,
    );

  // InPost moves the shipment through created, offers_prepared and offer_selected, and the parcel number can come a
  // moment after "confirmed".
  let shipment: InpostShipment;
  try {
    shipment = await waitWhile(
      () =>
        inpostRequest<InpostShipment>({
          path: `/v1/shipments/${id}`,
          errorMessage: "Nie udało się pobrać danych przesyłki InPost",
        }),
      ({ status, tracking_number }) =>
        status !== "confirmed" || !tracking_number,
      2000,
      10,
    );
  } catch (error) {
    logError("shipping.createInpostShipment.status", error);
    throw stuck("została utworzona, ale nie udało się sprawdzić jej statusu");
  }
  if (shipment.status !== "confirmed" || !shipment.tracking_number) {
    throw stuck(
      `nie została jeszcze potwierdzona (status: ${shipment.status})`,
    );
  }
  return { ...shipment, tracking_number: shipment.tracking_number };
}

/** The Allegro id of the shipment, once the creation command has finished. */
async function waitForAllegroShipment(commandId: string): Promise<string> {
  const stuck = (reason: string) =>
    new AppError(
      "EXTERNAL",
      `${reason} (komenda ${commandId}). Sprawdź w Allegro Wysyłam, czy przesyłka powstała, zanim utworzysz kolejną.`,
    );

  let status: ShipmentCreationCommandStatus;
  try {
    status = await waitWhile(
      () =>
        allegroRequest<ShipmentCreationCommandStatus>({
          path: `/shipment-management/shipments/create-commands/${commandId}`,
          errorMessage: "Błąd podczas pobierania statusu przesyłki Allegro",
        }),
      ({ status }) => status === "IN_PROGRESS",
      3000,
    );
  } catch (error) {
    logError("shipping.createAllegroShipment.status", error);
    throw stuck("Nie udało się sprawdzić statusu przesyłki Allegro");
  }

  if (status.status === "ERROR") {
    throw new AllegroError(
      formatAllegroError(
        "Wystąpił błąd podczas tworzenia przesyłki",
        status.errors,
      ),
      400,
      status.errors,
    );
  }
  if (status.status !== "SUCCESS" || !status.shipmentId) {
    throw stuck("Allegro nadal tworzy przesyłkę");
  }
  return status.shipmentId;
}

async function readCreatedAllegroShipment(
  shipmentId: string,
): Promise<CreatedShipment> {
  try {
    return CreatedShipmentSchema.parse(
      await allegroRequest({
        path: `/shipment-management/shipments/${shipmentId}`,
        errorMessage: "Błąd podczas pobierania danych przesyłki",
      }),
    );
  } catch (error) {
    logError("shipping.createAllegroShipment.details", error);
    throw new AppError(
      "EXTERNAL",
      `Przesyłka Allegro ${shipmentId} została utworzona, ale nie udało się pobrać jej numeru. Sprawdź ją w Allegro Wysyłam, zanim utworzysz kolejną.`,
    );
  }
}

/**
 * The part after the shipment exists. The label and the order write may fail without losing the shipment: the first
 * leaves the order without a label path (see `getLabelUrl`), the second returns the parcel number to the user.
 */
async function finishShipment(
  actor: Actor,
  operation: string,
  orderId: string,
  { shipment: previous }: StoredOrder,
  paid: PaidShipment,
): Promise<ShipmentResult> {
  const warnings: string[] = [];

  let labelPath: string | undefined;
  let labelUrl: string | null = null;
  try {
    const pdf = await fetchLabel(paid.carrier, paid.shipmentId);
    labelPath = await saveLabel(pdf, paid.labelName, paid.labelMetadata);
    labelUrl = await signedLabelUrl(labelPath, 24 * HOUR_MS);
    if (!labelUrl) throw new Error("The stored label is missing.");
  } catch (error) {
    logError(`shipping.${operation}.label`, error, orderId);
    warnings.push(
      "Przesyłka została utworzona i zapisana w zamówieniu, ale nie udało się pobrać etykiety. Pobierz ją z listy zamówień („Pobierz etykietę przesyłki”). Nie twórz drugiej przesyłki.",
    );
  }

  const now = getCurrentDateTimeInPoland();
  let isSaved = true;
  try {
    await saveShipment(actor, orderId, {
      isCreated: true,
      isPickupOrdered: paid.isPickupOrdered,
      parcelNumbers: [...(previous?.parcelNumbers ?? []), paid.parcelNumber],
      ...(labelPath && { labelFilePath: labelPath }),
      shipmentIds: {
        ...previous?.shipmentIds,
        [paid.parcelNumber]: paid.shipmentId,
      },
      isPickupAvailable: paid.isPickupAvailable,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      ...(paid.carrier && { carrier: paid.carrier }),
    });
  } catch (error) {
    logError(`shipping.${operation}.order`, error, orderId);
    isSaved = false;
    warnings.push(
      `Przesyłka została utworzona (numer ${paid.parcelNumber}), ale nie udało się zapisać jej w zamówieniu. Nie twórz drugiej przesyłki.`,
    );
  }

  return {
    shipmentId: paid.shipmentId,
    parcelNumber: paid.parcelNumber,
    labelUrl,
    labelPath: labelPath ?? null,
    isPickupAvailable: paid.isPickupAvailable,
    isSaved,
    warnings,
  };
}

async function fetchLabel(
  carrier: string | undefined,
  shipmentId: string,
): Promise<Buffer> {
  const pdf =
    carrier === INPOST_CARRIER
      ? await inpostRequestFile({
          path: `/v1/shipments/${shipmentId}/label`,
          errorMessage: "Nie udało się pobrać etykiety InPost",
        })
      : await allegroRequestFile({
          method: "POST",
          path: "/shipment-management/label",
          body: { shipmentIds: [shipmentId] },
          headers: { Accept: "application/octet-stream" },
          errorMessage: "Błąd podczas pobierania etykiety przesyłki Allegro",
        });
  if (pdf.length === 0) throw new AppError("EXTERNAL", "Pusta etykieta");
  return pdf;
}

/** Reads until the value settles. Returns the last value, pending or not; an error on the last attempt is thrown. */
async function waitWhile<T>(
  read: () => Promise<T>,
  isPending: (value: T) => boolean,
  pauseMs: number,
  attempts = 5,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const value = await read();
      if (!isPending(value) || attempt === attempts) return value;
    } catch (error) {
      if (attempt === attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }
}
