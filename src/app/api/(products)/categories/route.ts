import { NextRequest } from "next/server";
import { Category } from "@/modules/catalog/schemas";
import { createCategory } from "@/modules/catalog/server/categories";
import { guardRoute } from "@/server/auth/guards";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { apiResponse } from "@/server/helpers";

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const body = await request.json();
  const { name, allegroCategoryId, variantParameters, rootCategory } = body;

  const newCategory: Category = {
    name,
    allegroCategoryId,
    variantParameters,
    rootCategory,
  };

  const id = await createCategory(newCategory);
  return apiResponse("Kategoria została dodana.", 201, { id });
}

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getDocumentsFromAdminDB<Category>("categories");
  if (!data) {
    return apiResponse("Nie znaleziono kategorii.", 204);
  }

  return apiResponse("Kategorie zostały pobrane.", 200, data);
}
