import { getAllegroShippingRates } from "@/server-actions/allegro/shippingRates";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroShippingRates();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono cenników dostaw.", 204);
  }

  return apiResponse("Cenniki dostaw zostały pobrane.", 200, data);
}
