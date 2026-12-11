"use server";

import axios from "axios";
import {
  CreateInpostShipmentData,
  CreateInpostShipmentDataSchema,
  InpostShipment,
} from "@/firebase/schemas/inpost/shipmentsSchemas";
import { getInpostEnv } from "@/server/env";
import { verifyUser } from "../auth/auth";
import { handleInpostApiError } from "../errorHandlers";
import { getInpostHeaders } from "./global";

export async function createInpostShipment(
  createShipmentData: CreateInpostShipmentData,
): Promise<InpostShipment> {
  await verifyUser(["ADMIN", "VERIFIED"]);

  CreateInpostShipmentDataSchema.parse(createShipmentData);

  // Szablon lockerowy (small/medium/large) ma na stałe wagę 25 kg.
  // Przy kurierze InPost ignoruje weight z formularza, jeśli template jest w payloadzie.
  const shipmentPayload =
    createShipmentData.service === "inpost_courier_standard"
      ? {
          ...createShipmentData,
          parcels: createShipmentData.parcels.map(
            ({ template: _template, ...parcel }) => parcel,
          ),
        }
      : createShipmentData;

  const {
    NEXT_PUBLIC_INPOST_API_BASE_URL,
    NEXT_PUBLIC_INPOST_ORGANIZATION_ID,
  } = getInpostEnv();

  try {
    const response = await axios.post(
      `${NEXT_PUBLIC_INPOST_API_BASE_URL}/v1/organizations/${NEXT_PUBLIC_INPOST_ORGANIZATION_ID}/shipments`,
      shipmentPayload,
      {
        headers: getInpostHeaders(),
      },
    );
    return response.data;
  } catch (error) {
    handleInpostApiError(error, "Błąd podczas tworzenia przesyłki InPost.");
  }
}

export async function getInpostShipmentData(
  shipmentId: number,
): Promise<InpostShipment> {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const url = `${getInpostEnv().NEXT_PUBLIC_INPOST_API_BASE_URL}/v1/shipments/${shipmentId}`;

  try {
    const response = await axios.get(url, {
      headers: getInpostHeaders(),
    });

    return response.data;
  } catch (error) {
    handleInpostApiError(
      error,
      "Nie udało się pobrać danych przesyłki InPost.",
    );
  }
}

export async function getInpostShipmentLabel(
  shipmentId: number,
): Promise<Buffer> {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const url = `${getInpostEnv().NEXT_PUBLIC_INPOST_API_BASE_URL}/v1/shipments/${shipmentId}/label`;

  const headers = getInpostHeaders();

  try {
    const response = await axios.get(url, {
      headers,
      responseType: "arraybuffer",
    });

    return Buffer.from(response.data);
  } catch (error: any) {
    // Konwertuj buffer na JSON jeśli error.response.data to Buffer
    if (error.response?.data && Buffer.isBuffer(error.response.data)) {
      const errorText = error.response.data.toString("utf-8");
      try {
        error.response.data = JSON.parse(errorText);
      } catch {
        // Jeśli nie da się sparsować jako JSON, zostaw jako string
        error.response.data = errorText;
      }
    }

    handleInpostApiError(error, "Nie udało się pobrać etykiety InPost.");
  }
}
