"use server";

import axios, { AxiosError } from "axios";
import {
  AllegroAuthError,
  AllegroError,
  CreateShipmentData,
  DeliveryService,
  PickupCreationCommandStatus,
  PickupProposal,
  ShipmentCreationCommandStatus,
  ShipmentDetails,
} from "@/firebase/schemas/shipmentsSchemas";
import { getAllegroEnv } from "@/server/env";
import { requireUser } from "@/server-actions/auth/session";
import { handleAllegroApiError } from "../errorHandlers";
import { getAllegroUserAccessToken, getAllegroUserAccessTokens } from "./auth";
import { getSingleAllegroHeaders } from "./global";

export type DeliveryServicesReturnType = {
  AL1: DeliveryService[];
};

export async function getAllegroDeliveryServices(): Promise<
  DeliveryServicesReturnType | undefined
> {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/delivery-services`;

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
  salesChannel: "AL1",
): Promise<string | undefined> {
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/shipments/create-commands`;

  try {
    const response = await axios.post(url, { input: data }, { headers });
    return response.data.commandId;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas tworzenia przesyłki Allegro");
  }
}

export async function getShipmentStatus(
  commandId: string,
  salesChannel: "AL1",
): Promise<ShipmentCreationCommandStatus | undefined> {
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/shipments/create-commands/${commandId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(
      err,
      "Błąd podczas pobierania statusu przesyłki Allegro",
    );
  }
}

export async function getShipmentLabel(
  shipmentId: string,
  account: "AL1",
): Promise<Buffer | undefined> {
  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/label`;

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
      "Błąd podczas pobierania etykiety przesyłki Allegro",
    );
  }
}

export async function getShipmentDetails(
  shipmentId: string,
  salesChannel: "AL1",
): Promise<ShipmentDetails | undefined> {
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/shipments/${shipmentId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania danych przesyłki");
  }
}

export async function getPickupProposals(
  shipmentId: string,
  salesChannel: "AL1",
): Promise<PickupProposal[] | undefined> {
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/pickup-proposals`;

  try {
    const response = await axios.post(
      url,
      { shipmentIds: [shipmentId] },
      { headers },
    );
    return response.data[0].proposals[0].proposalItems;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania propozycji odbioru");
  }
}

export async function requestPickup(
  shipmentId: string,
  pickupDateProposalId: string,
  salesChannel: "AL1",
): Promise<string | undefined> {
  await requireUser(["ADMIN", "VERIFIED"]);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/pickups/create-commands`;

  try {
    const response = await axios.post(
      url,
      {
        input: {
          shipmentIds: [shipmentId],
          pickupDateProposalId: pickupDateProposalId,
        },
      },
      { headers },
    );
    return response.data.commandId;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas zamawiania podjazdu");
  }
}

export async function getCreatePickupStatus(
  commandId: string,
  salesChannel: "AL1",
): Promise<PickupCreationCommandStatus | undefined> {
  await requireUser(["ADMIN", "VERIFIED"]);
  const accessToken = await getAllegroUserAccessToken(salesChannel);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/shipment-management/pickups/create-commands/${commandId}`;

  try {
    const response = await axios.get(url, { headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(err, "Błąd podczas pobierania statusu podjazdu");
  }
}
