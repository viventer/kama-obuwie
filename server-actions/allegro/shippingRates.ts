"use server";

import axios from "axios";
import { getAllegroUserAccessTokens } from "./auth";
import { getSingleAllegroHeaders } from "./global";
import { handleAllegroApiError } from "../errorHandlers";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

export async function getAllegroShippingRates() {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${ALLEGRO_API_BASE_URL}/sale/shipping-rates`;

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
