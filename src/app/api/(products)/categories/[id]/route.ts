import { NextRequest } from "next/server";
import { getCategory } from "@/modules/catalog/server/queries";
import { guardRoute, requireUser } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const data = await getCategory(await requireUser(), id);
  // The parameters form reads `data.data` and shows its own message when the category is missing.
  return apiResponse("Pobrano kategorię.", 200, { data });
}
