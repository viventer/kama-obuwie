import "server-only";

import axios from "axios";
import { AllegroOffer } from "@/firebase/schemas/offersSchemas";
import { handleAllegroApiError } from "../errorHandlers";
import { getAllegroUserAccessToken } from "./auth";
import { getSingleAllegroHeaders } from "./global";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

/** No access check: a guest order changes stock too. The checked version is `editAllegroOffer` in offers.ts. */
export async function editAllegroOfferInternal(
  id: string,
  channel: "AL1",
  data: Partial<AllegroOffer>,
): Promise<void> {
  const accessToken = await getAllegroUserAccessToken(channel);
  const headers = getSingleAllegroHeaders(accessToken);

  const url = `${ALLEGRO_API_BASE_URL}/sale/product-offers/${id}`;

  try {
    await axios.patch(url, data, { headers });
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas edytowania oferty Allegro");
  }
}
