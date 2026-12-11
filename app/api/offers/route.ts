import { NextRequest } from "next/server";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { Offer } from "@/firebase/schemas/offersSchemas";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";
import { createOffer } from "@/server-actions/offers/offers";

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const body: Partial<Offer> = await request.json();
  const id = await createOffer(body);
  return apiResponse("Oferta została utworzona.", 201, { id });
}

export async function GET(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  const productIdParam = request.nextUrl.searchParams.get("productId");
  const signatureParam = request.nextUrl.searchParams.get("signature");
  const SKUParam = request.nextUrl.searchParams.get("SKU");
  const merchantCenterParam =
    request.nextUrl.searchParams.get("merchantCenter");

  const queryFn = (ref: FirebaseFirestore.CollectionReference) => {
    let query: FirebaseFirestore.Query = ref;

    if (productIdParam) {
      query = query.where("productId", "==", productIdParam);
    }

    if (signatureParam) {
      query = query.where("signature", "==", signatureParam);
    }

    if (SKUParam) {
      query = query.where("SKU", "==", SKUParam);
    }

    if (merchantCenterParam) {
      const isAddedToMerchantCenter =
        merchantCenterParam.toLowerCase() === "true";
      query = query.where(
        "isAddedToMerchantCenter",
        "==",
        isAddedToMerchantCenter,
      );
    }

    return query;
  };

  const data = await getDocumentsFromAdminDB<Offer>("offers", queryFn);
  if (!data) {
    return apiResponse("Nie znaleziono ofert.", 204);
  }

  return apiResponse("Oferty zostały pobrane.", 200, data);
}
