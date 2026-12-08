import { getAllegroWarranties } from "@/server-actions/allegro/afterSalesServices";
import { apiResponse } from "@/server-actions/helpers";
import { guardRoute } from "@/server-actions/auth/session";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroWarranties();
  if (!data || !data.AL1 || !data.AL2) {
    return apiResponse("Nie znaleziono warunków gwarancji.", 204);
  }

  return apiResponse("Warunki gwarancji zostały pobrane.", 200, data);
}
