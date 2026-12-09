import { AllegroRefund } from "@/firebase/schemas/ordersSchemas";
import { createAllegroRefund } from "@/server-actions/allegro/refunds";
import { apiResponse, apiErrorResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export type AllegroRefundCreateData = {
  refund: AllegroRefund;
  account: "AL1";
};

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const data: AllegroRefundCreateData = await request.json();

  // Guard D-AL2-1: nigdy nie wysyłamy zwrotu zamówienia AL2 do API Allegro.
  const account: string = data.account;
  if (account === "AL2") {
    return apiErrorResponse("Konto Allegro AL2 jest zamknięte", 400);
  }
  if (account !== "AL1") {
    return apiErrorResponse("Nieprawidłowe konto Allegro.", 400);
  }

  await createAllegroRefund(data.refund, "AL1");
  return apiResponse("Wpłata została zwrócona.", 201);
}
