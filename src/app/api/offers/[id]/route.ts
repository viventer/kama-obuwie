import type { NextRequest } from "next/server";
import { getPublicOffer } from "@/modules/offers/server/queries";
import { apiResponse } from "@/server/helpers";

/** Public: the product page and the cart refresh stock and prices with it. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const data = await getPublicOffer((await params).id);
  if (!data) return apiResponse("Oferta nie istnieje.", 404);
  return apiResponse("Pobrano ofertę.", 200, { data });
}
