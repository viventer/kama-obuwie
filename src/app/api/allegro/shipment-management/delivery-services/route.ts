import { getAllegroDeliveryServices } from "@/modules/shipping/server/allegroShipments";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroDeliveryServices();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono usług dostaw.", 204);
  }

  return apiResponse("Usługi dostaw zostały pobrane.", 200, data);
}
