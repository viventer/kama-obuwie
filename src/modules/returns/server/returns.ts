"use server";

import axios from "axios";
import { getAllegroUserAccessTokens } from "@/integrations/allegro/auth";
import { handleAllegroApiError } from "@/integrations/allegro/errorHandlers";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import { getAllegroEnv } from "@/server/env";
import { AllegroReturn } from "../schemas";

export type allegroReturnsResponse = {
  AL1: AllegroReturn[];
};

export async function getAllegroReturns(
  allegroOrderId?: string | null,
): Promise<allegroReturnsResponse | undefined> {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);

  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 dni w milisekundach
  const monthAgoISO = monthAgo.toISOString();

  let url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/order/customer-returns?createdAt.gte=${monthAgoISO}&limit=500`;

  // Dodaj filtrowanie po allegroOrderId jeśli został podany
  if (allegroOrderId) {
    url += `&orderId=${allegroOrderId}`;
  }

  try {
    const AL1Response = await axios.get(url, {
      headers: {
        ...headers,
        "Content-Type": "application/vnd.allegro.beta.v1+json",
        Accept: "application/vnd.allegro.beta.v1+json",
      },
    });

    const sortedAL1 = AL1Response.data.customerReturns.sort(
      (a: AllegroReturn, b: AllegroReturn) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return {
      AL1: sortedAL1,
    };
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas pobierania zwrotów z Allegro");
  }
}
