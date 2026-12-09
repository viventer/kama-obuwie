import axios from "axios";
import {
  getAllegroAccessTokensForBackgroundJob,
  getAllegroUserAccessToken,
  getAllegroUserAccessTokens,
} from "./auth";
import { getSingleAllegroHeaders } from "./global";
import { redirect } from "next/navigation";
import { verifyUser } from "../auth/auth";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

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
  // Zawsze nieobecne (konto AL2 zamknięte); opcjonalne tylko dla zgodności z
  // offers.ts (A4), który indeksuje odpowiedź po kanale.
  AL2?: ResponsibleProducer[];
};

// D-AL2-1: konto AL2 jest zamknięte. Typ szeroki dla zgodności z wywołującymi
// spoza tego zadania (offers.ts); wartość AL2 kończy się błędem w runtime.
type AllegroAccountParam = "AL1" | "AL2";

function assertAL1Account(
  channel: AllegroAccountParam,
): asserts channel is "AL1" {
  if (channel !== "AL1") {
    throw new Error("Konto Allegro AL2 jest zamknięte");
  }
}

export const DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME = "Wolka24Hurt.eu";

export async function getAllegroResponsibleProducersForChannel(
  channel: AllegroAccountParam,
  options?: { userId?: string; skipAuth?: boolean },
): Promise<ResponsibleProducer[]> {
  assertAL1Account(channel);
  let accessToken: string;
  if (options?.userId) {
    const tokens = await getAllegroAccessTokensForBackgroundJob();
    accessToken = tokens[channel];
  } else {
    accessToken = await getAllegroUserAccessToken(channel);
  }

  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/sale/responsible-producers`;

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
  channel: AllegroAccountParam,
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
  const url = `${ALLEGRO_API_BASE_URL}/sale/responsible-producers`;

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
  channel: AllegroAccountParam,
  options?: { userId?: string; skipAuth?: boolean }
): Promise<ResponsibleProducer> {
  if (!responsibleProducerId) {
    throw new Error("Brak responsibleProducerId.");
  }
  assertAL1Account(channel);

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
  const byIdUrl = `${ALLEGRO_API_BASE_URL}/sale/responsible-producers/${responsibleProducerId}`;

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
      const listUrl = `${ALLEGRO_API_BASE_URL}/sale/responsible-producers`;
      const listResp = await axios.get(listUrl, { headers });
      const list = (listResp.data?.responsibleProducers ||
        []) as ResponsibleProducer[];
      const found = list.find((p) => p.id === responsibleProducerId);
      if (!found) {
        throw new Error(
          `Nie znaleziono responsibleProducer o id=${responsibleProducerId} (fallback list).`
        );
      }
      return found;
    } catch (fallbackErr) {
      console.error(error);
      throw fallbackErr;
    }
  }
}
