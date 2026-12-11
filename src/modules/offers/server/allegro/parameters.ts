import "server-only";

import type { ProductParameters } from "@/modules/catalog/schemas";
import type { AllegroOfferParameters } from "@/modules/offers/schemas";

/** Product parameters in the Allegro shape, without empty ones and those the category does not have. */
export function formatAllegroProductParameters(
  parameters: Partial<ProductParameters>,
  /** Lowercase names of the parameters of the Allegro category. */
  availableNames: string[],
): AllegroOfferParameters {
  const result: AllegroOfferParameters = [];
  const entries = [
    ...Object.entries(parameters.required ?? {}),
    ...Object.entries(parameters.optional ?? {}),
  ];

  for (const [name, value] of entries) {
    if (!availableNames.includes(name.toLowerCase())) continue;
    // Allegro no longer has the "other brand" value.
    if (name === "Marka" && (value === "inna" || value === "Inna marka")) {
      result.push({ name, values: ["bez marki"] });
      continue;
    }
    const values = [value].flat().filter((item) => item !== "");
    if (values.length > 0) result.push({ name, values });
  }
  return result;
}

/** A new parameter replaces the one with the same name; the others stay. */
export function mergeAllegroParameters(
  current: AllegroOfferParameters,
  next: AllegroOfferParameters,
): AllegroOfferParameters {
  return [
    ...new Map(
      [...current, ...next].map((parameter) => [parameter.name, parameter]),
    ).values(),
  ];
}
