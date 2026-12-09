"use server";

import {
  AllegroRefund,
  AllegroRefundSchema,
} from "@/firebase/schemas/ordersSchemas";
import { getAllegroUserAccessToken } from "./auth";
import { getSingleAllegroHeaders } from "./global";
import { verifyUser } from "../auth/auth";
import { handleAllegroApiError } from "../errorHandlers";
import axios from "axios";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

export async function createAllegroRefund(
  allegroRefund: AllegroRefund,
  account: "AL1"
) {
  await verifyUser(["ADMIN", "VERIFIED"]);

  // Guard D-AL2-1: konto AL2 jest zamknięte, zwrot nigdy nie trafia do API Allegro.
  // Walidacja w runtime, bo wartość pochodzi z żądania / zamówienia.
  const requestedAccount: string = account;
  if (requestedAccount === "AL2") {
    throw new Error("Konto Allegro AL2 jest zamknięte");
  }
  if (requestedAccount !== "AL1") {
    throw new Error("Nieprawidłowy kanał sprzedaży Allegro.");
  }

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
