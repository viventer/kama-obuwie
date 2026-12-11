import { getAllegroResponsibleProducers } from "@/server-actions/allegro/responsibleProducers";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroResponsibleProducers();
  if (!data || !data.AL1) {
    return apiResponse("Nie znaleziono producentów odpowiedzialnych.", 204);
  }

  return apiResponse("Producenci odpowiedzialni zostali pobrani.", 200, data);
}
