import { getImageUrl } from "@/lib/image-url";
import type {
  ColorVariant,
  EditedPhoto,
  Product,
} from "@/modules/catalog/schemas";

export const getColorVariantName = (colorVariant: ColorVariant) => {
  const primaryColor = colorVariant.shade || colorVariant.color;
  const additionalColor = colorVariant.additionalColor;
  return `${primaryColor}${additionalColor ? "-" + additionalColor : ""}`;
};

export const getVariant = (
  { colorVariants }: Partial<Pick<Product, "colorVariants">>,
  name: string | undefined,
): ColorVariant | undefined =>
  colorVariants?.find((variant) => getColorVariantName(variant) === name);

/** The addresses of the edited photos of one color variant. The first one is the thumbnail. */
export const getVariantImages = (
  photos: EditedPhoto[] | undefined,
  name: string | undefined,
): string[] =>
  (photos ?? [])
    .filter((photo) => photo.colorVariantName === name)
    .map((photo) => getImageUrl(photo.filePath));
