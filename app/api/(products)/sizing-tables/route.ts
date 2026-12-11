import { NextRequest } from "next/server";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { SizingTable } from "@/firebase/schemas/productsSchemas";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";
import { createSizingTable } from "@/server-actions/products/sizingTables";

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const body = await request.json();
  const { name, insoleLengths } = body;
  const newSizingTable: SizingTable = {
    name,
    insoleLengths,
    sizingAccuracy: "normalna",
  };

  const id = await createSizingTable(newSizingTable);
  return apiResponse("Tabela rozmiarów została dodana.", 201, {
    id,
  });
}

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const sizingTables = await getDocumentsFromAdminDB("sizingTables");
  if (!sizingTables) {
    return apiResponse("Nie znaleziono tabel rozmiarów.", 204);
  }

  return apiResponse("Tabela rozmiarów została pobrana.", 200, sizingTables);
}
