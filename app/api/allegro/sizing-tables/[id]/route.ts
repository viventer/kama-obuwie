import { NextRequest } from "next/server";
import { AllegroSizingTable } from "@/firebase/schemas/productsSchemas";
import {
  getAllegroSizingTable,
  updateAllegroSizingTable,
} from "@/server-actions/allegro/sizingTables";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const account = request.nextUrl.searchParams.get("account");
  if (account === "AL2") {
    return apiResponse("Konto Allegro AL2 jest zamknięte.", 400);
  }

  const data = await getAllegroSizingTable(id, "AL1");
  if (!data) {
    return apiResponse("Nie znaleziono tabeli rozmiarów.", 204);
  }

  return apiResponse("Tabela rozmiarów została pobrana.", 200, data);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const allegroSizingTable: Omit<AllegroSizingTable, "template"> =
    await request.json();

  const { id } = await params;

  await updateAllegroSizingTable(id, allegroSizingTable);

  return apiResponse("Tabela rozmiarów została zaktualizowana.", 200);
}
