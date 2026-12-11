import { NextRequest } from "next/server";
import { AllegroSizingTable } from "@/firebase/schemas/productsSchemas";
import {
  createAllegroSizingTable,
  getAllegroSizingTables,
} from "@/server-actions/allegro/sizingTables";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET() {
  const denied = await guardRoute();
  if (denied) return denied;

  const data = await getAllegroSizingTables();
  if (!data) {
    return apiResponse("Nie znaleziono tabeli rozmiarów.", 204);
  }

  return apiResponse("Tabele rozmiarów zostały pobrane.", 200, data);
}

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const allegroSizingTable: AllegroSizingTable = await request.json();

  const id = await createAllegroSizingTable(allegroSizingTable);
  return apiResponse("Tabela rozmiarów została dodana.", 201, { id });
}
