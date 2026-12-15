import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { AllegroProductParametersResponse } from "../schemas";

/** No session check: the caller authorizes. */
export async function getProductParameters(
  allegroCategoryId: string,
  signal?: AbortSignal,
): Promise<AllegroProductParametersResponse> {
  const { parameters } = await allegroRequest<{
    parameters: AllegroProductParametersResponse;
  }>({
    path: `/sale/categories/${allegroCategoryId}/product-parameters`,
    errorMessage: "Błąd podczas pobierania parametrów kategorii Allegro",
    signal,
  });
  return parameters;
}

export async function getProductParametersNames(
  allegroCategoryId: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const parameters = await getProductParameters(allegroCategoryId, signal);
  return Object.values(parameters).map((p) => p.name.toLowerCase());
}
