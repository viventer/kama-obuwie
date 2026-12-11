"use server";

import axios from "axios";
import { getAllegroUserAccessTokens } from "@/integrations/allegro/auth";
import { handleAllegroApiError } from "@/integrations/allegro/errorHandlers";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import { getAllegroEnv } from "@/server/env";

export async function getAllegroShippingRates() {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/shipping-rates`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data,
    };
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas pobierania stawek dostawy z Allegro",
    );
  }
}
