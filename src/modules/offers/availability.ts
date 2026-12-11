import { ProductListingData } from "@/modules/catalog/schemas";
import type { Offer } from "./schemas";

export const orderByProductAvailability = (
  productA: ProductListingData,
  productB: ProductListingData,
): number => {
  const aUnavailable = Object.values(productA.availability).filter(
    (value) => value == 0,
  ).length;
  const bUnavailable = Object.values(productB.availability).filter(
    (value) => value == 0,
  ).length;

  return aUnavailable - bUnavailable;
};

export const validateAvailability = (
  availability: Offer["availability"],
  mode: "edit" | "create" = "create",
) => {
  if (!availability || Object.keys(availability).length === 0) {
    return {
      message: "Brak dostępności produktu",
      isValid: false,
    };
  }

  for (const [size, sizeAvailability] of Object.entries(availability)) {
    if (
      !sizeAvailability?.value ||
      sizeAvailability.value === "" ||
      (sizeAvailability.value === "0" && mode === "create")
    ) {
      return {
        message: `Minimalna dostępność dla rozmiaru ${size} wynosi 1.`,
        isValid: false,
      };
    }
  }
};
