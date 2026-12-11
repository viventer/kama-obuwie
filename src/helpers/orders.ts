import {
  EmailOrderData,
  Order,
  OrderWithId,
} from "@/firebase/schemas/ordersSchemas";
import { getShippingInfo } from "./store";

/**
 * Oczekiwana kwota płatności zamówienia w groszach (źródło prawdy: order.summary.totalToPay).
 */
export function getOrderAmountInGrosze(order: Pick<Order, "summary">): number {
  return Math.round(parseFloat(order.summary.totalToPay.amount) * 100);
}

export function transformOrderToEmailOrderData(
  order: OrderWithId,
): EmailOrderData {
  return {
    orderDetails: {
      status: order.fulfillment?.status!,
      number: order.number,
      id: order.id,
      createdAt: order.createdAt,
      deliveryDate: getShippingInfo(new Date(order.createdAt), true),
    },
    paymentType: order.paymentType,
    buyer: {
      email: order.buyer.email,
      phoneNumber: order.buyer.phoneNumber ?? "",
    },
    delivery: {
      method: order.delivery!.method,
      address: order.delivery?.address || null,
      pickupPoint: order.delivery?.pickupPoint || null,
      parcelNumber: order.shipment?.parcelNumbers?.[0] || null,
    },
    orderedItems: order.lineItems,
    totalToPay: order.summary.totalToPay,
    deliveryPrice: {
      amount: order.delivery?.cost?.amount ?? "0.00",
      currency: order.delivery?.cost?.currency ?? "PLN",
    },
  };
}
