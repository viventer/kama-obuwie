import { NextRequest } from "next/server";
import { Product } from "@/modules/catalog/schemas";
import { updateProduct } from "@/modules/catalog/server/products";
import { guardRoute } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { apiResponse } from "@/server/helpers";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { data } = await getDocumentFromAdminDB("products", id);
  if (!data) {
    return apiResponse("Produkt nie istnieje.", 404);
  }
  return apiResponse("Pobrano produkt.", 200, data);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const body: Partial<Product> = await request.json();
  const isLegacy = request.nextUrl.searchParams.get("isLegacy") === "true";

  await updateProduct(id, body, isLegacy);

  return apiResponse("Produkt został zaktualizowany.", 200);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { data, ref } = await getDocumentFromAdminDB("products", id);
  if (!data) {
    return apiResponse("Produkt nie istnieje.", 404);
  }

  await ref.delete();
  return apiResponse("Produkt został usunięty.", 200);
}
