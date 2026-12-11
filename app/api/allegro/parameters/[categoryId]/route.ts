import { getProductParameters } from "@/server-actions/allegro/products";
import { apiResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ categoryId: string }>;
  },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { categoryId } = await params;

  const productParameters = await getProductParameters(categoryId);
  if (!productParameters) {
    return apiResponse("Nie znaleziono parametrów.", 204);
  }
  return apiResponse("Pobrano parametry.", 200, productParameters);
}
