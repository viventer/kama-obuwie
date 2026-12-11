import { NextRequest } from "next/server";
import { Product } from "@/modules/catalog/schemas";
import { updateProduct } from "@/modules/catalog/server/service";
import { guardRoute, requireUser } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const body: Partial<Product> = await request.json();

  await updateProduct(await requireUser(), id, body);

  return apiResponse("Produkt został zaktualizowany.", 200);
}
