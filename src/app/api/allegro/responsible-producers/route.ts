import { getAllegroResponsibleProducers } from "@/modules/offers/server/allegro/responsibleProducers";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroResponsibleProducers();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono producentów odpowiedzialnych.", 204);
  }

  return apiResponse("Producenci odpowiedzialni zostali pobrani.", 200, data);
}
