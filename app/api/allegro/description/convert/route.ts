import { NextRequest } from "next/server";
import {
  Description,
  DescriptionVariable,
} from "@/firebase/schemas/productsSchemas";
import { convertToAllegroDescription } from "@/helpers/allegroOffers";
import { guardRoute } from "@/server-actions/auth/session";
import { apiResponse } from "@/server-actions/helpers";

export type ConvertDescriptionBody = {
  description: Description;
  imagesUrls: string[];
  variableValues: Record<DescriptionVariable, string>;
};

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  try {
    const { description, imagesUrls, variableValues }: ConvertDescriptionBody =
      await request.json();

    const allegroDescription = await convertToAllegroDescription(
      description,
      imagesUrls,
      variableValues,
    );

    return apiResponse(
      "Opis został skonwertowany do formatu Allegro.",
      200,
      allegroDescription,
    );
  } catch (error) {
    return apiResponse(`Błąd podczas konwersji opisu: ${error}`, 500);
  }
}
