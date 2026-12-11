import { getAllegroDeliveryServices } from "@/server-actions/allegro/shipmentManagement";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroDeliveryServices();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono usług dostaw.", 204);
  }

  return apiResponse("Usługi dostaw zostały pobrane.", 200, data);
}
