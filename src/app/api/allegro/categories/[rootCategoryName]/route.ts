import { NextRequest } from "next/server";
import { RootCategory } from "@/modules/catalog/schemas";
import { getAllegroCategories } from "@/modules/catalog/server/allegroCategories";
import { guardRoute } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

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
