import { NextRequest } from "next/server";
import { Order } from "@/modules/orders/schemas";
import { updateOrder } from "@/modules/orders/server/orders";
import { deleteOrderReversingSale } from "@/modules/stats/server/salesStats";
import { guardRoute } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { apiResponse } from "@/server/helpers";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { data } = await getDocumentFromAdminDB("orders", id);
  if (!data) {
    return apiResponse("Zamówienie nie istnieje.", 404);
  }
  return apiResponse("Pobrano zamówienie.", 200, data);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const body: Partial<Order> = await request.json();

  await updateOrder(id, body);

  return apiResponse("Zamówienie zostało zaaktualizowane.", 200);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const removed = await deleteOrderReversingSale(id);
  if (!removed) {
    return apiResponse("Zamówienie nie istnieje.", 404);
  }

  return apiResponse("Zamówienie zostało usunięte.", 200);
}
