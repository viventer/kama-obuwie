import { AllegroOrderStatus } from "@/firebase/schemas/ordersSchemas";
import { updateAllegroOrderStatus } from "@/server-actions/allegro/orders";
import { apiResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export type AllegroStatusUpdateData = {
  status: AllegroOrderStatus;
  account: "AL1" | "AL2";
};

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;

  const data: AllegroStatusUpdateData = await request.json();

  await updateAllegroOrderStatus(id, data.status, data.account);
  return apiResponse("Status zamówienia został zaaktualizowany.", 201);
}
