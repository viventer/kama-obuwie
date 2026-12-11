import { NextRequest } from "next/server";
import { RootCategory } from "@/firebase/schemas/productsSchemas";
import { getAllegroCategories } from "@/server-actions/allegro/categories";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ rootCategoryName: string }>;
  },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { rootCategoryName } = await params;
  const categories = await getAllegroCategories(
    rootCategoryName as RootCategory,
  );
  return apiResponse("Pobrano kategorie.", 200, categories);
}
