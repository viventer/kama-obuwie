import "server-only";

import { randomUUID } from "node:crypto";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import type { Offer } from "@/modules/offers/schemas";
import { generateOrderNumber } from "@/modules/orders/orderNumber";
import type { Order } from "@/modules/orders/schemas";
import { AppError } from "@/server/errors";
import { getDocumentFromAdminDB } from "@/server/firestore";
import type { PlaceOrder } from "../schemas";

/**
 * Turns the cart and the form into an order. Prices and stock are read from the offers.
 * `PlaceOrderSchema` guarantees the address of a courier order and the pickup point of a parcel locker order.
 */
export async function buildOrder({
  checkoutData,
  shoppingCartItems,
}: PlaceOrder): Promise<Order> {
  const isCOD = checkoutData.paymentMethod === "COD";
  const isCourier = checkoutData.deliveryMethod === "courier";

  let totalPrice = 0;

  const lineItems: Order["lineItems"] = await Promise.all(
    shoppingCartItems.map(async (item) => {
      const { data } = await getDocumentFromAdminDB<Offer>(
        "offers",
        item.offerId,
      );
      const available = Number(data?.availability[item.size]?.value ?? 0);
      if (!data || !(available >= item.quantity)) {
        throw new AppError(
          "CONFLICT",
          "Niektóre produkty są już niedostępne. Usuń je z koszyka przed złożeniem zamówienia.",
        );
      }
      if (!data.SKU || !data.sellingPrices.DTC) {
        throw new Error(`Offer ${item.offerId} has no SKU or no DTC price.`);
      }

      const unitPrice = parseFloat(data.sellingPrices.DTC);
      totalPrice += unitPrice * item.quantity;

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

  const totalToPay =
    totalPrice >= 55
      ? totalPrice.toFixed(2)
      : (Number(totalPrice) + 9.99).toFixed(2);

  const order: Order & { delivery: NonNullable<Order["delivery"]> } = {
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
      method: checkoutData.deliveryMethod,
      // The form keeps a chosen parcel locker after a change to the courier.
      pickupPoint: isCourier ? null : (checkoutData.pickupPoint ?? null),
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

  const { address } = checkoutData;
  if (isCourier && address) {
    order.delivery.address = {
      firstName: checkoutData.firstName,
      lastName: checkoutData.lastName,
      street: address.street,
      city: address.city,
      zipCode: address.postalCode,
      countryCode: "PL",
      companyName: null,
      phoneNumber: checkoutData.phoneNumber,
      buildingNumber: address.buildingNumber,
      // Firestore refuses undefined.
      apartmentNumber: address.apartmentNumber ?? "",
    };
  }

  return order;
}
