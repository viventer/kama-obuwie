import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { readDocument } from "@/server/read-document";
import { transformOrderToEmailOrderData } from "../emailData";
import {
  type ChangeOrderStatus,
  type ChangeOrderStatusResult,
  type FulfillmentStatus,
  type Order,
  OrderSchema,
  type OrderShipment,
  type Refund,
  type StoredOrder,
} from "../schemas";
import { syncOrderSaleStats } from "./createOrder";
import { sendOrderEmail } from "./orderEmails";
import { updateOrder } from "./updateOrder";

export { syncAllegroOrders } from "./allegroOrders";
export { createOrder } from "./createOrder";
export { sendOrderEmail } from "./orderEmails";

/** What the user reads when a step after the saved status fails. */
const STATUS_WARNINGS = {
  email: "Status został zapisany, ale e-mail do klienta nie został wysłany.",
  allegro:
    "Status został zapisany, ale Allegro nie dostało nowego statusu. Zmień go w panelu Allegro.",
};

/**
 * Saves the status, then tells the customer and Allegro. The saved status stays when one of those two fails
 * (owner decision A4): the failure is logged and returned as a warning.
 */
export async function changeOrderStatus(
  actor: Actor,
  { orderId, status }: ChangeOrderStatus,
): Promise<ChangeOrderStatusResult> {
  authorize(actor, "panel.access");

  const before = await requireOrder(orderId);

  const patch: Partial<Order> = { fulfillment: { status } };
  if (before.fulfillment?.status !== status) {
    patch.statusChangedAt = new Date().toISOString();
  }
  await adminDB.collection("orders").doc(orderId).update(patch);
  await syncOrderSaleStats(orderId);

  // The e-mail shows the new status.
  const order: StoredOrder = { ...before, ...patch };
  const warnings: string[] = [];
  const warn = (step: keyof typeof STATUS_WARNINGS) => (error: unknown) => {
    logError(`orders.changeStatus.${step}`, error, orderId);
    warnings.push(STATUS_WARNINGS[step]);
  };

  if (status === "SENT" || status === "CANCELLED") {
    await sendStatusEmail(order, status).catch(warn("email"));
  }
  // The AL2 account is closed: its orders change only in the app.
  if (order.salesChannel === "AL1" && order.allegroId) {
    await updateAllegroOrderStatus(actor, order.allegroId, status).catch(
      warn("allegro"),
    );
  }

  const { id, salesChannel, allegroId, allegroPayment, refund, shipment } =
    order;
  return {
    warnings,
    order: { id, salesChannel, allegroId, allegroPayment, refund, shipment },
  };
}

export async function markMessageRead(
  actor: Actor,
  orderId: string,
): Promise<void> {
  authorize(actor, "panel.access");
  const { messageToSeller } = await requireOrder(orderId);
  if (!messageToSeller) {
    throw new AppError("INVALID", "Zamówienie nie ma wiadomości.");
  }
  await updateOrder(orderId, {
    messageToSeller: { ...messageToSeller, isRead: true },
  });
}

export async function markInvoiceAdded(
  actor: Actor,
  orderId: string,
): Promise<void> {
  authorize(actor, "panel.access");
  const { invoice } = await requireOrder(orderId);
  if (!invoice) {
    throw new AppError("INVALID", "Zamówienie nie wymaga faktury.");
  }
  await updateOrder(orderId, {
    invoice: { ...invoice, sendingMethod: "inBox", isAdded: true },
  });
}

/** Replaces the whole `shipment` field. */
export async function saveShipment(
  actor: Actor,
  orderId: string,
  shipment: OrderShipment,
): Promise<void> {
  authorize(actor, "panel.access");
  await updateOrder(orderId, { shipment });
}

/**
 * Replaces the whole `refund` field. `cancelOrder` also cancels the order, in the same write and without an e-mail;
 * Allegro gets that status from `updateAllegroOrderStatus`, called by the refund service after its own Allegro step.
 */
export async function saveRefund(
  actor: Actor,
  orderId: string,
  refund: Refund,
  { cancelOrder = false }: { cancelOrder?: boolean } = {},
): Promise<void> {
  authorize(actor, "panel.access");
  await updateOrder(orderId, {
    refund,
    ...(cancelOrder && { fulfillment: { status: "CANCELLED" } }),
  });
}

/** Only for AL1 orders: the AL2 account is closed. `allegroOrderId` is the order's `allegroId`. */
export async function updateAllegroOrderStatus(
  actor: Actor,
  allegroOrderId: string,
  status: FulfillmentStatus,
): Promise<void> {
  authorize(actor, "panel.access");
  await allegroRequest({
    method: "PUT",
    path: `/order/checkout-forms/${allegroOrderId}/fulfillment`,
    body: { status },
    errorMessage: "Błąd podczas zmiany statusu zamówienia w Allegro",
  });
}

async function requireOrder(orderId: string): Promise<StoredOrder> {
  const order = await readDocument<StoredOrder>("orders", orderId, OrderSchema);
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  return order;
}

async function sendStatusEmail(
  order: StoredOrder,
  status: "SENT" | "CANCELLED",
): Promise<void> {
  const { number, paymentType } = order;
  if (!number || !paymentType) {
    throw new Error("The order has no number or paymentType.");
  }
  await sendOrderEmail({
    templateName: status === "SENT" ? "orderSent" : "orderCancelled",
    to: order.buyer.email,
    subject: `Twoje zamówienie #${number} zostało ${status === "SENT" ? "wysłane" : "anulowane"}`,
    emailOrderData: transformOrderToEmailOrderData({
      ...order,
      number,
      paymentType,
    }),
  });
}
