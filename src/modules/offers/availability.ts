import { ProductListingData } from "@/modules/catalog/schemas";
import type { Availability, Offer } from "./schemas";

/** A size is for sale when its stock is set and not zero. */
export const isSizeAvailable = (stock: Availability): boolean =>
  Boolean(stock.value) && stock.value !== "0";

export const orderByProductAvailability = (
  productA: ProductListingData,
  productB: ProductListingData,
): number => {
  const aUnavailable = Object.values(productA.availability).filter(
    (value) => value === 0,
  ).length;
  const bUnavailable = Object.values(productB.availability).filter(
    (value) => value === 0,
  ).length;

  return aUnavailable - bUnavailable;
};

/** A stock of 0 is allowed: the size is saved and gets no offer on Allegro. An empty one is not. */
export const validateAvailability = (availability: Offer["availability"]) => {
  if (!availability || Object.keys(availability).length === 0) {
    return {
      message: "Brak dostępności produktu",
      isValid: false,
    };
  }

  for (const [size, sizeAvailability] of Object.entries(availability)) {
    if (!sizeAvailability?.value) {
      return {
        message: `Wpisz dostępność dla rozmiaru ${size}.`,
        isValid: false,
      };
    }
  }
};
