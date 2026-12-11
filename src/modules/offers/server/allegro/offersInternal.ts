import "server-only";

import axios from "axios";
import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { handleAllegroApiError } from "@/integrations/allegro/errorHandlers";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import { getAllegroEnv } from "@/server/env";
import { AllegroOffer } from "../../schemas";

/** No access check: a guest order changes stock too. The checked version is `editAllegroOffer` in offers.ts. */
export async function editAllegroOfferInternal(
  id: string,
  channel: "AL1",
  data: Partial<AllegroOffer>,
): Promise<void> {
  const accessToken = await getAllegroUserAccessToken(channel);
  const headers = getSingleAllegroHeaders(accessToken);

  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/product-offers/${id}`;

  try {
    await axios.patch(url, data, { headers });
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas edytowania oferty Allegro");
  }
}
