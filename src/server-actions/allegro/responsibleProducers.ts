import axios from "axios";
import { redirect } from "next/navigation";
import { getAllegroEnv } from "@/server/env";
import { verifyUser } from "../auth/auth";
import {
  getAllegroAccessTokensForBackgroundJob,
  getAllegroUserAccessToken,
  getAllegroUserAccessTokens,
} from "./auth";
import { getSingleAllegroHeaders } from "./global";

export type ResponsibleProducer = {
  id: string;
  name: string;
  producerData: {
    tradeName: string;
    address: {
      countryCode: string;
      street: string;
      postalCode: string;
      city: string;
    };
    contact: {
      email: string;
      phoneNumber: string | undefined;
      formUrl: string | undefined;
    };
  };
};

export type ResponsibleProducersResponse = {
  AL1: ResponsibleProducer[];
};

export const DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME = "Wolka24Hurt.eu";

export async function getAllegroResponsibleProducersForChannel(
  channel: "AL1",
  options?: { userId?: string; skipAuth?: boolean },
): Promise<ResponsibleProducer[]> {
  let accessToken: string;
  if (options?.userId) {
    const tokens = await getAllegroAccessTokensForBackgroundJob();
    accessToken = tokens[channel];
  } else {
    accessToken = await getAllegroUserAccessToken(channel);
  }

  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/responsible-producers`;

  try {
    const resp = await axios.get(url, { headers });
    return (resp.data?.responsibleProducers || []) as ResponsibleProducer[];
  } catch (error) {
    console.error(error);
    return [];
  }
}

export async function resolveAllegroResponsibleProducerName(
  producerName: string,
  channel: "AL1",
  options?: {
    availableProducers?: ResponsibleProducer[];
    userId?: string;
    skipAuth?: boolean;
  },
): Promise<string> {
  const trimmedName = producerName.trim();
  const availableProducers =
    options?.availableProducers ??
    (await getAllegroResponsibleProducersForChannel(channel, options));

  if (availableProducers.some((producer) => producer.name === trimmedName)) {
    return trimmedName;
  }

  console.warn(
    `Producent odpowiedzialny "${trimmedName}" nie jest dostępny na koncie Allegro (${channel}). Używam domyślnego: ${DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME}.`,
  );

  return DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME;
}

export async function getAllegroResponsibleProducers(): Promise<
  ResponsibleProducersResponse | undefined
> {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();

  if (!AL1AccessToken) {
    redirect("/admin-auth/allegro-connect");
  }

  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/responsible-producers`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data.responsibleProducers,
    };
  } catch (error) {
    console.error(error);
  }
}

export async function getAllegroResponsibleProducer(
  responsibleProducerId: string,
  channel: "AL1",
  options?: { userId?: string; skipAuth?: boolean },
): Promise<ResponsibleProducer> {
  if (!responsibleProducerId) {
    throw new Error("Brak responsibleProducerId.");
  }

  if (!options?.userId && !options?.skipAuth) {
    await verifyUser(["ADMIN", "VERIFIED"]);
  }

  let accessToken: string;
  if (options?.userId) {
    const tokens = await getAllegroAccessTokensForBackgroundJob();
    accessToken = tokens[channel];
  } else {
    accessToken = await getAllegroUserAccessToken(channel);
  }

  const headers = getSingleAllegroHeaders(accessToken);

  // Allegro endpoint dla pojedynczego zasobu
  const byIdUrl = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/responsible-producers/${responsibleProducerId}`;

  try {
    const resp = await axios.get(byIdUrl, { headers });
    const data = resp.data;
    if (!data) {
      throw new Error("Brak danych producenta odpowiedzialnego.");
    }
    return data as ResponsibleProducer;
  } catch (error: any) {
    // Fallback: niektóre konta/wersje API potrafią nie udostępniać GET by-id.
    // Wtedy pobierz listę i znajdź po ID.
    try {
      const listUrl = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/responsible-producers`;
      const listResp = await axios.get(listUrl, { headers });
      const list = (listResp.data?.responsibleProducers ||
        []) as ResponsibleProducer[];
      const found = list.find((p) => p.id === responsibleProducerId);
      if (!found) {
        throw new Error(
          `Nie znaleziono responsibleProducer o id=${responsibleProducerId} (fallback list).`,
        );
      }
      return found;
    } catch (fallbackErr) {
      console.error(error);
      throw fallbackErr;
    }
  }
}
