import "server-only";

import {
  lookupTransaction,
  registerTransaction,
  verifyTransaction,
} from "@/integrations/p24/client";
import type { TransactionNotificationData } from "@/integrations/p24/schemas";
import {
  getOrderAmountInGrosze,
  transformOrderToEmailOrderData,
} from "@/modules/orders/emailData";
import type {
  Order,
  OrderWithId,
  P24Transaction,
} from "@/modules/orders/schemas";
import { createOrder } from "@/modules/orders/server/createOrder";
import { sendOrderEmail } from "@/modules/orders/server/orderEmails";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import type { PlacedOrder, PlaceOrder } from "../schemas";
import { buildOrder } from "./buildOrder";
import { recordVerifiedPayment } from "./recordPayment";
import { reportMismatchedPayment } from "./unappliedPayment";

const EMAIL_TIMEOUT_MS = 5_000;
const LOOKUP_TIMEOUT_MS = 5_000;

/** Public: a guest buys without a session. Prices and stock come from the offers, not from the cart. */
export async function placeOrder(input: PlaceOrder): Promise<PlacedOrder> {
  const order = await buildOrder(input);
  const id = await createOrder(order);

  // Sent within the request (Cloud Run may throttle the CPU after the response), but the checkout does not wait for
  // Resend longer than this. A failed e-mail does not affect the order.
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      sendOrderEmail({
        templateName: "orderCreated",
        to: order.buyer.email,
        subject: "Potwierdzenie złożenia zamówienia",
        emailOrderData: transformOrderToEmailOrderData({ ...order, id }),
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("The e-mail timed out.")),
          EMAIL_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    logError("checkout.placeOrder.email", error, id);
  } finally {
    clearTimeout(timer);
  }

  return { id, number: order.number, totalToPay: order.summary.totalToPay };
}

/**
 * Public: opens a P24 payment for an unpaid order and returns the address of the payment page.
 * The amount and the e-mail come from the order.
 */
export async function registerPayment(
  orderId: string,
): Promise<{ url: string }> {
  const { data: order } = await getDocumentFromAdminDB<OrderWithId>(
    "orders",
    orderId,
  );
  if (!order) {
    throw new AppError("NOT_FOUND", "Zamówienie o podanym id nie istnieje");
  }
  if (order.paymentType !== "P24") {
    throw new AppError(
      "CONFLICT",
      "To zamówienie nie jest opłacane przez Przelewy24.",
    );
  }
  if (order.fulfillment?.status !== "UNPAID") {
    throw new AppError("CONFLICT", "Zamówienie nie oczekuje na płatność.");
  }

  let alreadyPaid: boolean;
  try {
    alreadyPaid = await recordEarlierPayments(order);
  } catch (error) {
    logError("checkout.recordEarlierPayments", error, orderId);
    throw new AppError(
      "EXTERNAL",
      "Nie udało się potwierdzić wcześniejszej płatności. Spróbuj ponownie za chwilę.",
    );
  }
  if (alreadyPaid) {
    throw new AppError(
      "CONFLICT",
      "To zamówienie zostało już opłacone. Odśwież stronę, aby zobaczyć jego status.",
    );
  }

  const amount = getOrderAmountInGrosze(order);
  const { sessionId, url } = await registerTransaction({
    orderId,
    orderNumber: order.number,
    amount,
    email: order.buyer.email,
  });
  await savePaymentSession(orderId, { sessionId, amount, status: "INITIATED" });
  return { url };
}

/**
 * A customer may have paid an earlier session whose notification never reached us.
 * Asks P24 about every INITIATED session of the order and records the paid ones.
 * A failed lookup is logged and does not block a new payment; a failure to record a paid session does.
 * Returns true when the order turned out to be paid already.
 */
async function recordEarlierPayments(order: OrderWithId): Promise<boolean> {
  const orderAmount = getOrderAmountInGrosze(order);
  const sessions = (order.P24Transactions ?? []).filter(
    (t) => t.status === "INITIATED" && t.amount === orderAmount,
  );

  const outcomes = await Promise.all(
    sessions.map(async ({ sessionId, amount }): Promise<boolean> => {
      let p24OrderId: number;
      try {
        const payment = await lookupTransaction(
          sessionId,
          amount,
          LOOKUP_TIMEOUT_MS,
        );
        if (payment.state === "unpaid") return false;
        p24OrderId = payment.orderId;
        if (payment.state === "unverified") {
          const verified = await verifyTransaction({
            sessionId,
            amount,
            orderId: p24OrderId,
          });
          if (!verified) return false;
        }
      } catch (error) {
        logError(`checkout.checkSession ${sessionId}`, error, order.id);
        return false;
      }
      await recordVerifiedPayment(order.id, sessionId, p24OrderId);
      return true;
    }),
  );
  return outcomes.includes(true);
}

/** The order may have changed during the call to P24, so it is re-read and only this one transaction is appended. */
async function savePaymentSession(
  orderId: string,
  session: P24Transaction,
): Promise<void> {
  const orderRef = adminDB.collection("orders").doc(orderId);
  const stillUnpaid = await adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    const current = snapshot.data() as Order | undefined;
    if (current?.fulfillment?.status !== "UNPAID") return false;
    transaction.update(orderRef, {
      P24Transactions: [...(current.P24Transactions ?? []), session],
      P24SessionIds: [...(current.P24SessionIds ?? []), session.sessionId],
    });
    return true;
  });
  if (!stillUnpaid) {
    throw new AppError("CONFLICT", "Zamówienie nie oczekuje na płatność.");
  }
}

export type ConfirmPaymentResult =
  | { status: "done" }
  /** The payment is not confirmed yet: P24 has to repeat the notification. */
  | { status: "retry" }
  | { status: "rejected"; reason: string };

/**
 * Applies a payment notification to its order. There is no session: call it only with a notification whose signature
 * was checked by `parseP24Notification`.
 */
export async function confirmPayment(
  notification: TransactionNotificationData,
): Promise<ConfirmPaymentResult> {
  const { sessionId, amount, orderId: p24OrderId } = notification;

  const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
    ref.where("P24SessionIds", "array-contains", sessionId).limit(1),
  );
  const order = orders?.[0];
  if (!order) {
    return { status: "rejected", reason: "no order has this session" };
  }

  const transaction = order.P24Transactions?.find(
    (t) => t.sessionId === sessionId,
  );
  if (!transaction) {
    return { status: "rejected", reason: "transaction missing on the order" };
  }
  if (transaction.status === "COMPLETED" || transaction.status === "FAILED") {
    return { status: "done" };
  }

  // The amount must match both the stored transaction and the order.
  const expectedAmount = getOrderAmountInGrosze(order);
  if (transaction.amount !== amount || amount !== expectedAmount) {
    await reportMismatchedPayment({ order, sessionId, p24OrderId, amount });
    return {
      status: "rejected",
      reason: `amount ${amount} does not match the order (${expectedAmount})`,
    };
  }

  // Anything but a verified payment leaves the transaction INITIATED and asks P24 to retry.
  if (!(await isPaymentVerified(notification, order.id))) {
    return { status: "retry" };
  }
  await recordVerifiedPayment(order.id, sessionId, p24OrderId);
  return { status: "done" };
}

/**
 * True when P24 has accepted the payment. If verify fails (timeout, lost response, already verified),
 * P24 may still have verified it, and P24 stops retrying the notification once it has,
 * so P24 itself is asked before giving up.
 */
async function isPaymentVerified(
  { sessionId, amount, orderId: p24OrderId }: TransactionNotificationData,
  orderId: string,
): Promise<boolean> {
  try {
    const verified = await verifyTransaction({
      sessionId,
      amount,
      orderId: p24OrderId,
    });
    if (!verified) {
      console.error(
        `P24 status: verify answered an unexpected status for order ${orderId}, session ${sessionId}`,
      );
    }
    return verified;
  } catch (error) {
    logError(`checkout.verifyPayment ${sessionId}`, error, orderId);
  }

  const payment = await lookupTransaction(sessionId, amount);
  return payment.state === "verified";
}
