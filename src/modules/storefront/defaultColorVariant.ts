import { isSizeAvailable } from "@/modules/offers/availability";
import type { OfferWithId } from "@/modules/offers/schemas";

/**
 * The color that the product page opens when the address names none: the first one with a size in stock. With every
 * color sold out it is the first one.
 */
export const defaultColorVariant = (
  colorVariantNames: string[],
  offers: Record<string, Pick<OfferWithId, "availability">>,
): string =>
  colorVariantNames.find((name) =>
    Object.values(offers[name]?.availability ?? {}).some(isSizeAvailable),
  ) ?? colorVariantNames[0];
