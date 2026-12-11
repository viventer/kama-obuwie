import { getAllegroReturns } from "@/server-actions/allegro/returns";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET(request: Request) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const allegroOrderId = searchParams.get("allegroOrderId");

  const data = await getAllegroReturns(allegroOrderId);
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono zwrotów.", 204);
  }

  return apiResponse("Zwroty zostały pobrane.", 200, data);
}
