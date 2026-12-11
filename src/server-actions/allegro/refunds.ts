"use server";

import axios from "axios";
import {
  AllegroRefund,
  AllegroRefundSchema,
} from "@/firebase/schemas/ordersSchemas";
import { requireUser } from "@/server/auth/guards";
import { getAllegroEnv } from "@/server/env";
import { handleAllegroApiError } from "../errorHandlers";
import { getAllegroUserAccessToken } from "./auth";
import { getSingleAllegroHeaders } from "./global";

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
