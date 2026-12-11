"use server";

import axios from "axios";
import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { handleAllegroApiError } from "@/integrations/allegro/errorHandlers";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import { AllegroRefund, AllegroRefundSchema } from "@/modules/orders/schemas";
import { requireUser } from "@/server/auth/guards";
import { getAllegroEnv } from "@/server/env";

export async function createAllegroRefund(
  allegroRefund: AllegroRefund,
  account: "AL1",
) {
  await requireUser();

  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/payments/refunds`;

  AllegroRefundSchema.parse(allegroRefund);

  try {
    await axios.post(url, allegroRefund, {
      headers,
    });
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas tworzenia zwrotu w Allegro");
  }
}
