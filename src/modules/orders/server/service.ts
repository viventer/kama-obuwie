import "server-only";

import { adminDB } from "@/firebase/firebaseAdmin";
import { type Order, OrderSchema } from "@/firebase/schemas/ordersSchemas";
import { transformOrderToEmailOrderData } from "@/helpers/orders";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { readDocument } from "@/server/read-document";
import { updateAllegroOrderStatus } from "@/server-actions/allegro/orders";
import { sendOrderEmail } from "@/server-actions/emails/orderEmails";
import { syncOrderSaleStats } from "@/server-actions/orders/createOrder";
import type {
  ChangeOrderStatus,
  ChangeOrderStatusResult,
  StoredOrder,
} from "../schemas";

/**
 * Saves the status, then tells the customer and Allegro. The saved status stays when one of those two fails
 * (owner decision A4): the failure is logged and returned as a warning.
 */
export async function changeOrderStatus(
  actor: Actor,
  { orderId, status }: ChangeOrderStatus,
): Promise<ChangeOrderStatusResult> {
  authorize(actor, "panel.access");

  const before = await readDocument<StoredOrder>(
    "orders",
    orderId,
    OrderSchema,
  );
  if (!before) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");

  const patch: Partial<Order> = { fulfillment: { status } };
  if (before.fulfillment?.status !== status) {
    patch.statusChangedAt = new Date().toISOString();
  }
  await adminDB.collection("orders").doc(orderId).update(patch);
  await syncOrderSaleStats(orderId);

  // The e-mail shows the new status.
  const order: StoredOrder = { ...before, ...patch };
  const warnings: ChangeOrderStatusResult["warnings"] = [];
  const warn = (step: (typeof warnings)[number]) => (error: unknown) => {
    logError(`orders.changeStatus.${step}`, error, orderId);
    warnings.push(step);
  };

  if (status === "SENT" || status === "CANCELLED") {
    await sendStatusEmail(order, status).catch(warn("email"));
  }
  // The AL2 account is closed: its orders change only in the app.
  if (order.salesChannel === "AL1" && order.allegroId) {
    await updateAllegroOrderStatus(order.allegroId, status, "AL1").catch(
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
