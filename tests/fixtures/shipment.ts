import type { CreateInpostShipmentForm } from "@/modules/shipping/schemas";

/** What the label form sends, with the sizes typed by the user. */
export const buildShipmentForm = (
  orderId: string,
): CreateInpostShipmentForm => ({
  orderId,
  reference: "ZAM-TEST",
  receiver: {
    firstName: "Jan",
    lastName: "Kowalski",
    street: "Testowa",
    buildingNumber: "1 / 2",
    city: "Warszawa",
    postalCode: "00-001",
  },
  lockerSize: "small",
  size: { lengthCm: "64", widthCm: "38", heightCm: 19, weightKg: "1.5" },
});
