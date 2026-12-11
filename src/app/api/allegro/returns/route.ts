import { getAllegroReturns } from "@/modules/returns/server/returns";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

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
