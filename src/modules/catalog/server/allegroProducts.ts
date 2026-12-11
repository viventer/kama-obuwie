import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";

type DictionaryValue = {
  id: string;
  value: string;
  dependsOnValueIds: string[];
};

type Restrictions = {
  multipleChoices: boolean;
};

export type AllegroProductParameter = {
  id: string;
  name: string;
  type: "dictionary" | "float" | "integer" | "string" | "boolean";
  required: boolean;
  requiredIf: null;
  displayedIf: null;
  dictionary?: DictionaryValue[];
  restrictions?: Restrictions;
  unit: string | null;
};

export type AllegroProductParametersResponse = {
  [key: string]: AllegroProductParameter;
};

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
