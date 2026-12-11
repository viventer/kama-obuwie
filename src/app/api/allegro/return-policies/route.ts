import { getAllegroReturnPolicies } from "@/server-actions/allegro/afterSalesServices";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroReturnPolicies();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono warunków zwrotów.", 204);
  }

  return apiResponse("Warunki zwrotów zostały pobrane.", 200, data);
}
