import { NextRequest } from "next/server";
import { getSizingTable } from "@/modules/catalog/server/queries";
import { guardRoute, requireUser } from "@/server/auth/guards";
import { apiResponse } from "@/server/helpers";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const data = await getSizingTable(await requireUser(), id);
  if (!data) {
    return apiResponse("Tabela rozmiarów nie istnieje.", 404);
  }
  return apiResponse("Pobrano tabelę rozmiarów.", 200, data);
}
