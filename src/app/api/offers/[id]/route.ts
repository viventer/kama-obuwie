import { NextRequest } from "next/server";
import { Offer } from "@/modules/offers/schemas";
import { updateOffer } from "@/modules/offers/server/offers";
import { guardRoute } from "@/server/auth/guards";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { apiResponse } from "@/server/helpers";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const data = await getDocumentFromAdminDB("offers", id);
  if (!data) {
    return apiResponse("Oferta nie istnieje.", 404);
  }
  return apiResponse("Pobrano ofertę.", 200, data);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const body: Partial<Offer> = await request.json();

  console.log("Otrzymane dane do aktualizacji oferty:", body);
  await updateOffer(id, body);

  return apiResponse("Oferta została zaaktualizowana.", 200);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  const { id } = await params;
  const { data, ref } = await getDocumentFromAdminDB("offers", id);
  if (!data) {
    return apiResponse("Oferta nie istnieje.", 404);
  }

  await ref.delete();
  return apiResponse("Oferta została usunięta.", 200);
}
