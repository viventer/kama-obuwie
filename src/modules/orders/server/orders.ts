"use server";

import { randomUUID } from "crypto";
import { PickupPointSchema } from "@/lib/common-schemas";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import { Offer } from "@/modules/offers/schemas";
import { requireUser } from "@/server/auth/guards";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import { generateOrderNumber } from "@/server/helpers";
import { FrontendOrder, Order } from "../schemas";

export const getOrderByAllegroId = async (allegroId: string) => {
  await requireUser();

  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref.where("allegroId", "==", allegroId).limit(1),
  );

  if (!orders) {
    throw new Error("Zamówienie o podanym ID nie istnieje.");
  }

  return orders[0];
};

export const transformFrontendOrderToOrder = async (
  frontendOrder: FrontendOrder,
): Promise<Order> => {
  const checkoutData = frontendOrder.checkoutData;
  const shoppingCartItems = frontendOrder.shoppingCartItems;
  const isCOD = checkoutData.paymentMethod === "COD";
  const isCourier = checkoutData.deliveryMethod === "courier";

  let totalPrice = 0;

  const lineItems: Order["lineItems"] = await Promise.all(
    shoppingCartItems.map(async (item) => {
      const { data } = await getDocumentFromAdminDB<Offer>(
        "offers",
        item.offerId,
      );
      if (!data) {
        console.error("oferta nie istnieje");
        throw new Error("Oferta nie istnieje.");
      }

      if (!data.SKU) {
        console.error("oferta nie ma przypisanego SKU");
        throw new Error("Oferta nie ma przypisanego SKU.");
      }

      if (!data.sellingPrices.DTC) {
        console.error("oferta nie ma przypisanej ceny sprzedaży DTC");
        throw new Error("Oferta nie ma przypisanej ceny sprzedaży DTC.");
      }

      const unitPrice = parseFloat(data.sellingPrices.DTC);
      totalPrice += unitPrice * item.quantity;

      const isValidQuantity =
        Number(data.availability[item.size].value) >= item.quantity;

      if (!isValidQuantity) {
        console.error(
          `Niewystarczająca ilość produktu ${data.SKU} w rozmiarze ${item.size}.`,
        );
        throw new Error(
          `Niewystarczająca ilość produktu ${data.SKU} w rozmiarze ${item.size}.`,
        );
      }

      return {
        id: randomUUID(),
        offer: {
          id: item.offerId,
          thumbnail: item.thumbnailUrl,
          allegroId: null,
          name: `${item.categoryName} ${item.brand ? item.brand : ""}`.trim(),
          signature: data.signature,
          size: item.size,
          SKU: data.SKU,
        },
        quantity: item.quantity,
        price: {
          amount: unitPrice.toFixed(2),
          currency: "PLN",
        },
        reconcilation: null,
        discount: null,
      };
    }),
  );

  if (!isCourier) {
    try {
      PickupPointSchema.parse(checkoutData.pickupPoint);
    } catch (error) {
      throw new Error("Nieprawidłowe dane punktu odbioru.");
    }
  }

  const totalToPay =
    totalPrice >= 55
      ? totalPrice.toFixed(2)
      : (Number(totalPrice) + 9.99).toFixed(2);

  const formattedOrder: Order = {
    number: generateOrderNumber("DTC"),
    messageToSeller: null,
    allegroId: null,
    buyer: {
      email: checkoutData.email,
      firstName: checkoutData.firstName,
      lastName: checkoutData.lastName,
      phoneNumber: checkoutData.phoneNumber,
      guest: true,
      preferences: {
        language: "PL",
      },
      companyName: null,
    },
    paymentType: isCOD ? "COD" : "P24",
    fulfillment: {
      status: isCOD ? "NEW" : "UNPAID",
    },
    delivery: {
      address: null,
      method: checkoutData.pickupPoint ? "parcelLocker" : "courier",
      pickupPoint: checkoutData.pickupPoint || null,
      cost: {
        amount: totalPrice >= 55 ? "0.00" : "9.99",
        currency: "PLN",
      },
      smart: null,
      calculatedNumberOfPackages: null,
    },
    invoice: null,
    lineItems: lineItems,
    summary: {
      totalToPay: {
        amount: totalToPay,
        currency: "PLN",
      },
    },
    updatedAt: getCurrentDateTimeInPoland(),
    createdAt: getCurrentDateTimeInPoland(),
    salesChannel: "DTC",
  };

  if (isCourier) {
    formattedOrder.delivery!.address = {
      firstName: checkoutData.firstName,
      lastName: checkoutData.lastName,
      street: checkoutData.address!.street,
      city: checkoutData.address!.city,
      zipCode: checkoutData.address!.postalCode,
      countryCode: "PL",
      companyName: null,
      phoneNumber: checkoutData.phoneNumber,
      buildingNumber: checkoutData.address!.buildingNumber,
      apartmentNumber: checkoutData.address?.apartmentNumber,
    };
  }

  return formattedOrder;
};
