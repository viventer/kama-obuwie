import "server-only";

import { choosingSizeImageFilePath } from "@/lib/constants";
import type {
  ColorVariant,
  Description,
  DescriptionVariable,
  Product,
  SizingTable,
} from "@/modules/catalog/schemas";
import { convertToAllegroDescription } from "@/modules/offers/allegroOffers";
import type { AllegroOffer } from "@/modules/offers/schemas";
import { getFormattedSizingTable } from "@/modules/offers/sizingTableHtml";
import { getImageUrl } from "@/server/storage-urls";

export type InsoleLength = SizingTable["insoleLengths"][number];

/** The "how to choose a size" picture is always the last one: the description refers to it by position. */
export async function withChoosingSizeImage(
  images: string[],
): Promise<string[]> {
  const url = await getImageUrl(choosingSizeImageFilePath);
  if (!url) return images;
  return [...images.filter((image) => image !== url), url];
}

export function findInsoleLength(
  sizingTable: Pick<SizingTable, "insoleLengths"> | null | undefined,
  size: string,
): InsoleLength | undefined {
  return sizingTable?.insoleLengths.find(
    (item) =>
      item.size.toString() === size || Number(item.size) === Number(size),
  );
}

export function formatInsoleLength(insoleLength: number): string {
  return `${insoleLength.toString().replace(".", ",")} cm`;
}

/** The product description with the variables filled for one size. */
export async function buildSizeDescription({
  product,
  description,
  offerTitle,
  colorVariant,
  images,
  insoleLength,
  insoleLengths,
}: {
  product: Pick<Product, "brand" | "manufacturerCode">;
  description: Description;
  offerTitle: string;
  colorVariant: ColorVariant;
  images: string[];
  insoleLength: InsoleLength;
  insoleLengths: InsoleLength[];
}): Promise<AllegroOffer["description"]> {
  const variables: Record<DescriptionVariable, string> = {
    rozmiar: insoleLength.size.toString(),
    kolor: colorVariant.color,
    marka: product.brand || "",
    "kod producenta": product.manufacturerCode || "",
    rozmiarówka: getFormattedSizingTable(insoleLengths),
    "długość wkładki": formatInsoleLength(insoleLength.insoleLength),
    "tytuł oferty": offerTitle,
  };
  return convertToAllegroDescription(description, images, variables);
}
