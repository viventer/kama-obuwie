import { NextRequest } from "next/server";
import { FulfillmentStatus } from "@/modules/orders/schemas";
import { updateAllegroOrderStatus } from "@/modules/orders/server/service";
import { guardRoute, requireUser } from "@/server/auth/guards";
import { apiErrorResponse, apiResponse } from "@/server/helpers";

export type AllegroStatusUpdateData = {
  status: FulfillmentStatus;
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

  await updateAllegroOrderStatus(await requireUser(), id, data.status);
  return apiResponse("Status zamówienia został zaaktualizowany.", 201);
}
