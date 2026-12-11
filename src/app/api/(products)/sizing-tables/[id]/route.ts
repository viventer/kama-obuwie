import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { SizingTable, SizingTableWithId } from "@/modules/catalog/schemas";
import { updateSizingTable } from "@/modules/catalog/server/sizingTables";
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
  const result = await getDocumentFromAdminDB<SizingTableWithId>(
    "sizingTables",
    id,
  );
  const { data } = result;
  if (!data) {
    return apiResponse("Tabela rozmiarów nie istnieje.", 404);
  }
  return apiResponse("Pobrano tabelę rozmiarów.", 200, data);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const body: Partial<SizingTable> = await request.json();

  await updateSizingTable(id, body);

  return apiResponse("Tabela rozmiarów została zaktualizowana.", 200);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { data, ref } = await getDocumentFromAdminDB("sizingTables", id);
  if (!data) {
    return apiResponse("Tabela rozmiarów nie istnieje.", 404);
  }

  await ref.delete();
  revalidatePath("/admin-panel/sizing-tables");
  return apiResponse("Tabela rozmiarów została usunięta.", 200);
}
