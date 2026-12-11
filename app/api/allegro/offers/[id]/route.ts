import { NextRequest } from "next/server";
import { AllegroOffer } from "@/firebase/schemas/offersSchemas";
import {
  editAllegroOffer,
  getAllegroOffer,
} from "@/server-actions/allegro/offers";
import { guardRoute } from "@/server-actions/auth/session";
import { apiErrorResponse, apiResponse } from "@/server-actions/helpers";

export type PatchAllegroOfferBody = {
  offerPartial: Partial<AllegroOffer>;
  salesChannel: "AL1";
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const { offerPartial, salesChannel }: PatchAllegroOfferBody =
      await request.json();

    const { id } = await params;

    if (salesChannel !== "AL1") {
      return apiResponse(
        "Parametr salesChannel jest wymagany i musi być AL1. Konto Allegro AL2 jest zamknięte.",
        400,
      );
    }

    await editAllegroOffer(id, salesChannel, offerPartial);

    return apiResponse("Oferta na Allegro została zaktualizowana.", 200);
  } catch (err: any) {
    if (err?.allegroErrors && err?.status) {
      return apiErrorResponse(
        "Nie udało się zaktualizować oferty na Allegro",
        err.status,
        err.allegroErrors,
        {
          step: "offer_update",
          originalMessage: err.message,
        },
      );
    }

    return apiErrorResponse(
      "Nie udało się zaktualizować oferty na Allegro",
      500,
      null,
      {
        step: "offer_update",
        originalMessage: err?.message,
      },
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const salesChannel = searchParams.get("salesChannel");
    const { id } = await params;

    if (salesChannel !== "AL1") {
      return apiResponse(
        "Parametr salesChannel jest wymagany i musi być AL1. Konto Allegro AL2 jest zamknięte.",
        400,
      );
    }

    const offer = await getAllegroOffer(id, salesChannel);

    return apiResponse("Oferta na Allegro została pobrana.", 200, offer);
  } catch (err: any) {
    if (err?.allegroErrors && err?.status) {
      return apiErrorResponse(
        "Nie udało się pobrać oferty z Allegro",
        err.status,
        err.allegroErrors,
        {
          step: "offer_get",
          originalMessage: err.message,
        },
      );
    }

    return apiErrorResponse(
      "Nie udało się pobrać oferty z Allegro",
      500,
      null,
      {
        step: "offer_get",
        originalMessage: err?.message,
      },
    );
  }
}
