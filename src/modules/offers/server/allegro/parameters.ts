import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type {
  AllegroOfferParameters,
  ColorVariant,
  ProductParameters,
} from "@/modules/catalog/schemas";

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

/**
 * Adds the parameters that come from the variant, the size and the offer; names depend on rootCategory. A parameter
 * without a value is left out, never filled with a placeholder such as "brak": Allegro refuses values outside its list.
 */
export function addMissingAllegroParameters(
  formattedProductParameters: AllegroOfferParameters,
  rootCategory: string,
  insoleLength: { size: string; insoleLength: number } | null | undefined,
  colorVariant: ColorVariant,
  manufacturerCode: string,
  EAN?: string,
): AllegroOfferParameters {
  const formattedManufacturerCode = `${manufacturerCode} ${getColorVariantName(
    colorVariant,
  )}`;
  const shadeValue = colorVariant.shade;
  const additionalColorValue = colorVariant.additionalColor;

  const sizeParameterName =
    rootCategory === "obuwie dziecięce" ? "Rozmiar (new)" : "Rozmiar";

  const insoleLengthParameterName =
    rootCategory === "obuwie dziecięce"
      ? "Długość wkładki wew."
      : "Długość wkładki";

  const allegroProductParameters: AllegroOfferParameters = [
    ...formattedProductParameters,
    ...(insoleLength
      ? ([
          {
            name: sizeParameterName,
            values: [insoleLength.size.toString()],
          },
          {
            name: insoleLengthParameterName,
            values: [insoleLength.insoleLength.toString()],
          },
        ] as AllegroOfferParameters)
      : []),
    {
      name: "Kolor",
      values: [colorVariant.color],
    },
    {
      name: "Kod producenta",
      values: [formattedManufacturerCode],
    },
  ];

  if (shadeValue) {
    allegroProductParameters.push({
      name: "Odcień",
      values: [shadeValue],
    });
  }

  if (additionalColorValue) {
    allegroProductParameters.push({
      name: "Kolor dodatkowy",
      values: [additionalColorValue],
    });
  }

  if (EAN) {
    allegroProductParameters.push({
      name: "EAN (GTIN)",
      values: [EAN],
    });
  }

  return allegroProductParameters;
}
