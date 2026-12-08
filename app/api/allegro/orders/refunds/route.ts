import { AllegroRefund } from "@/firebase/schemas/ordersSchemas";
import { createAllegroRefund } from "@/server-actions/allegro/refunds";
import { apiResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export type AllegroRefundCreateData = {
  refund: AllegroRefund;
  account: "AL1" | "AL2";
};

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const data: AllegroRefundCreateData = await request.json();

  await createAllegroRefund(data.refund, data.account);
  return apiResponse("Wpłata została zwrócona.", 201);
}
