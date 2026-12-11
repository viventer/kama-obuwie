import { guardRoute } from "@/server/auth/guards";
import { getAllegroWarranties } from "@/server-actions/allegro/afterSalesServices";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroWarranties();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono warunków gwarancji.", 204);
  }

  return apiResponse("Warunki gwarancji zostały pobrane.", 200, data);
}
