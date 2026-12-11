import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroProductParametersResponse } from "../schemas";

/** No session check: the caller authorizes. */
export async function getProductParameters(
  allegroCategoryId: string,
): Promise<AllegroProductParametersResponse> {
  const { parameters } = await allegroRequest<{
    parameters: AllegroProductParametersResponse;
  }>({
    path: `/sale/categories/${allegroCategoryId}/product-parameters`,
    errorMessage: "Błąd podczas pobierania parametrów kategorii Allegro",
  });
  return parameters;
}

export async function getProductParametersNames(
  allegroCategoryId: string,
): Promise<string[]> {
  const parameters = await getProductParameters(allegroCategoryId);
  return Object.values(parameters).map((p) => p.name.toLowerCase());
}
