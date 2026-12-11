import axios from "axios";
import { getAllegroClientAccessToken } from "@/integrations/allegro/auth";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import { getAllegroEnv } from "@/server/env";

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

export async function getProductParameters(
  allegroCategoryId: string,
): Promise<AllegroProductParametersResponse> {
  const accessToken = await getAllegroClientAccessToken();
  const allegroHeaders = getSingleAllegroHeaders(accessToken);
  const url = `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/categories/${allegroCategoryId}/product-parameters`;
  const response = await axios.get(url, {
    headers: allegroHeaders,
  });

  if (response.status !== 200) {
    throw new Error("Failed to fetch product parameters");
  }

  const parameters = response.data.parameters;
  return parameters;
}

export async function getProductParametersNames(
  allegroCategoryId: string,
): Promise<string[]> {
  const parameters = await getProductParameters(allegroCategoryId);
  return Object.values(parameters).map((p) => p.name.toLowerCase());
}
