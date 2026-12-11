"use server";

import axios from "axios";
import { getAllegroEnv } from "@/server/env";
import { handleAllegroApiError } from "../errorHandlers";
import { getAllegroUserAccessTokens } from "./auth";
import { getSingleAllegroHeaders } from "./global";

export async function getAllegroReturnPolicies() {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/after-sales-service-conditions/return-policies`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data.returnPolicies,
    };
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas pobierania polityk zwrotów z Allegro",
    );
  }
}

export async function getAllegroImpliedWarranties() {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/after-sales-service-conditions/implied-warranties`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data.impliedWarranties,
    };
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas pobierania gwarancji z Allegro");
  }
}

export async function getAllegroWarranties() {
  const { AL1: AL1AccessToken } = await getAllegroUserAccessTokens();
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/after-sales-service-conditions/warranties`;

  try {
    const AL1Response = await axios.get(url, { headers });

    return {
      AL1: AL1Response.data.warranties,
    };
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas pobierania warunków gwarancji z Allegro",
    );
  }
}
