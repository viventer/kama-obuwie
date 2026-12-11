"use server";

import axios from "axios";
import {
  AllegroRefund,
  AllegroRefundSchema,
} from "@/firebase/schemas/ordersSchemas";
import { verifyUser } from "../auth/auth";
import { handleAllegroApiError } from "../errorHandlers";
import { getAllegroUserAccessToken } from "./auth";
import { getSingleAllegroHeaders } from "./global";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

export async function createAllegroRefund(
  allegroRefund: AllegroRefund,
  account: "AL1",
) {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/payments/refunds`;

  AllegroRefundSchema.parse(allegroRefund);

  try {
    await axios.post(url, allegroRefund, {
      headers,
    });
  } catch (error) {
    handleAllegroApiError(error, "Błąd podczas tworzenia zwrotu w Allegro");
  }
}
