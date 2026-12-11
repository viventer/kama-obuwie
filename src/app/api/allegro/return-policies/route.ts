import { getAllegroReturnPolicies } from "@/modules/offers/server/allegro/afterSalesServices";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroReturnPolicies();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono warunków zwrotów.", 204);
  }

  return apiResponse("Warunki zwrotów zostały pobrane.", 200, data);
}
