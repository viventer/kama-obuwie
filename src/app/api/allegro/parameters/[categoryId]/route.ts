import { NextRequest } from "next/server";
import { getProductParameters } from "@/modules/catalog/server/allegroProducts";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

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
