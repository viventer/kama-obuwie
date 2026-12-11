import { AllegroOrderStatus } from "@/firebase/schemas/ordersSchemas";
import { updateAllegroOrderStatus } from "@/server-actions/allegro/orders";
import { apiResponse, apiErrorResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export type AllegroStatusUpdateData = {
  status: AllegroOrderStatus;
  account: "AL1";
};

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;

  const data: AllegroStatusUpdateData = await request.json();

  // Guard D-AL2-1: nigdy nie wysyłamy zamówienia AL2 do API Allegro.
  const account: string = data.account;
  if (account === "AL2") {
    return apiErrorResponse("Konto Allegro AL2 jest zamknięte", 400);
  }
  if (account !== "AL1") {
    return apiErrorResponse("Nieprawidłowe konto Allegro.", 400);
  }

  await updateAllegroOrderStatus(id, data.status, "AL1");
  return apiResponse("Status zamówienia został zaaktualizowany.", 201);
}
