"use server";

import { requireUser } from "@/server-actions/auth/session";
import axios, { AxiosError } from "axios";
import { getAllegroUserAccessToken, getAllegroUserAccessTokens } from "./auth";
import { getSingleAllegroHeaders } from "./global";
import {
  CreateShipmentData,
  DeliveryService,
  ShipmentCreationCommandStatus,
  ShipmentDetails,
  AllegroError,
  AllegroAuthError,
  PickupProposal,
  PickupCreationCommandStatus,
} from "@/firebase/schemas/shipmentsSchemas";
import { handleAllegroApiError } from "../errorHandlers";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

// D-AL2-1: konto AL2 jest zamknięte. Typ pozostaje szeroki do czasu, aż
// wywołujący (route'y label/pickup, strona pickup) zawężą wartość po
// sprawdzeniu `=== "AL1"`; zamówienie AL2 nigdy nie trafi do API AL1.
type AllegroAccountParam = "AL1" | "AL2";

function assertAL1Account(account: AllegroAccountParam): asserts account is "AL1" {
  if (account !== "AL1") {
    throw new Error("Konto Allegro AL2 jest zamknięte");
  }
}

export type DeliveryServicesReturnType = {
  AL1: DeliveryService[];
};

export async function getAllegroDeliveryServices(): Promise<
  DeliveryServicesReturnType | undefined
> {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/delivery-services`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data.services,
    };
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas pobierania usług przewoźników");
  }
}

export async function createAllegroShipment(
  data: CreateShipmentData,
  salesChannel: AllegroAccountParam
): Promise<string | undefined> {
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/shipments/create-commands`;

  try {
    const response = await axios.post(url, { input: data }, { headers });
    return response.data.commandId;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas tworzenia przesyłki Allegro");
  }
}

export async function getShipmentStatus(
  commandId: string,
  salesChannel: AllegroAccountParam
): Promise<ShipmentCreationCommandStatus | undefined> {
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/shipments/create-commands/${commandId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(
      err,
      "Błąd podczas pobierania statusu przesyłki Allegro"
    );
  }
}

export async function getShipmentLabel(
  shipmentId: string,
  account: AllegroAccountParam
): Promise<Buffer | undefined> {
  assertAL1Account(account);
  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/label`;

  const data = {
    shipmentIds: [shipmentId],
  };

  try {
    const response = await axios.post(url, data, {
      headers: {
        ...headers,
        Accept: "application/octet-stream",
      },
      responseType: "arraybuffer", // Ważne dla danych binarnych
    });

    const buffer = Buffer.from(response.data);

    return buffer;
  } catch (err) {
    handleAllegroApiError(
      err,
      "Błąd podczas pobierania etykiety przesyłki Allegro"
    );
  }
}

export async function getShipmentDetails(
  shipmentId: string,
  salesChannel: AllegroAccountParam
): Promise<ShipmentDetails | undefined> {
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/shipments/${shipmentId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania danych przesyłki");
  }
}

export async function getPickupProposals(
  shipmentId: string,
  salesChannel: AllegroAccountParam
): Promise<PickupProposal[] | undefined> {
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/pickup-proposals`;

  try {
    const response = await axios.post(
      url,
      { shipmentIds: [shipmentId] },
      { headers }
    );
    return response.data[0].proposals[0].proposalItems;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania propozycji odbioru");
  }
}

export async function requestPickup(
  shipmentId: string,
  pickupDateProposalId: string,
  salesChannel: AllegroAccountParam
): Promise<string | undefined> {
  await requireUser(["ADMIN", "VERIFIED"]);
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/pickups/create-commands`;

  try {
    const response = await axios.post(
      url,
      {
        input: {
          shipmentIds: [shipmentId],
          pickupDateProposalId: pickupDateProposalId,
        },
      },
      { headers }
    );
    return response.data.commandId;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas zamawiania podjazdu");
  }
}

export async function getCreatePickupStatus(
  commandId: string,
  salesChannel: AllegroAccountParam
): Promise<PickupCreationCommandStatus | undefined> {
  await requireUser(["ADMIN", "VERIFIED"]);
  assertAL1Account(salesChannel);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/shipment-management/pickups/create-commands/${commandId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania statusu podjazdu");
  }
}
