import { ColorVariant } from "@/modules/catalog/schemas";

export const getColorVariantName = (colorVariant: ColorVariant) => {
  const primaryColor = colorVariant.shade || colorVariant.color;
  const additionalColor = colorVariant.additionalColor;
  return `${primaryColor}${additionalColor ? "-" + additionalColor : ""}`;
};
