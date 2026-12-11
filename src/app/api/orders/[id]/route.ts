import { NextRequest } from "next/server";
import { Order } from "@/modules/orders/schemas";
import { updateOrder } from "@/modules/orders/server/updateOrder";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { stats: _stats, ...fields }: Partial<Order> = await request.json();

  await updateOrder(id, fields);

  return apiResponse("Zamówienie zostało zaaktualizowane.", 200);
}
