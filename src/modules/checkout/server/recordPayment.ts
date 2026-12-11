import "server-only";

import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import { transformOrderToEmailOrderData } from "@/modules/orders/emailData";
import type { Order, OrderWithId } from "@/modules/orders/schemas";
import { sendOrderEmail } from "@/modules/orders/server/orderEmails";
import { reconcileOrderSale } from "@/modules/stats/server/salesStats";
import { logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { reportUnappliedPayment } from "./unappliedPayment";

type PaymentRecord =
  | { kind: "ignored" }
  | {
      kind: "recorded";
      order: OrderWithId;
      /** In grosz. */
      amount: number;
      /** False when the order did not wait for this payment: a second one, or an order no longer UNPAID. */
      movedToNew: boolean;
      isRedundant: boolean;
    };

/**
 * Re-reads the order inside a transaction and marks only this one P24 transaction COMPLETED.
 * An order that is no longer UNPAID (e.g. cancelled) is never moved to NEW.
 */
function markTransactionCompleted(
  orderId: string,
  sessionId: string,
): Promise<PaymentRecord> {
  const orderRef = adminDB.collection("orders").doc(orderId);

  return adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    const current = snapshot.data() as Order | undefined;
    const transactions = current?.P24Transactions ?? [];
    const target = transactions.find((t) => t.sessionId === sessionId);
    if (!current || !target || target.status !== "INITIATED") {
      return { kind: "ignored" };
    }

    const isRedundant = transactions.some((t) => t.status === "COMPLETED");
    const movedToNew = !isRedundant && current.fulfillment?.status === "UNPAID";

    const patch: Partial<Order> = {
      P24Transactions: transactions.map((t) =>
        t.sessionId === sessionId
          ? { ...t, status: "COMPLETED", isRedundant }
          : t,
      ),
      updatedAt: getCurrentDateTimeInPoland(),
    };
    if (movedToNew) {
      patch.fulfillment = { status: "NEW" };
      patch.statusChangedAt = new Date().toISOString();
    }

    transaction.update(orderRef, patch);
    return {
      kind: "recorded",
      order: { ...current, ...patch, id: orderId },
      amount: target.amount,
      movedToNew,
      isRedundant,
    };
  });
}

/**
 * Records a payment that P24 has verified. Shared by the status webhook and the register route,
 * and idempotent per session: only the call that marks the transaction counts the sale and sends the e-mail.
 * Throws when the payment could not be saved, after logging the identifiers needed to fix the order by hand.
 */
export async function recordVerifiedPayment(
  orderId: string,
  sessionId: string,
  p24OrderId: number,
): Promise<void> {
  let record: PaymentRecord;
  try {
    record = await markTransactionCompleted(orderId, sessionId);
  } catch (error) {
    console.error(
      `P24 PAYMENT VERIFIED BUT NOT RECORDED: order ${orderId}, session ${sessionId}, P24 order ${p24OrderId}: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    throw error;
  }
  if (record.kind === "ignored") return;

  if (record.movedToNew) {
    await afterPaymentConfirmed(record.order);
  } else {
    await reportUnappliedPayment({
      order: record.order,
      sessionId,
      p24OrderId,
      amount: record.amount,
      reason: record.isRedundant ? "second payment" : "order not unpaid",
    });
  }
}

/** Runs only in the request that moved the order to NEW. Failures here never change the response. */
async function afterPaymentConfirmed(order: OrderWithId): Promise<void> {
  try {
    await reconcileOrderSale(order.id);
  } catch (error) {
    logError("checkout.paymentStats", error, order.id);
  }

  try {
    await sendOrderEmail({
      templateName: "orderPaymentConfirmation",
      to: order.buyer.email,
      subject: `Potwierdzenie płatności za zamówienie #${order.number}`,
      emailOrderData: transformOrderToEmailOrderData(order),
    });
  } catch (error) {
    logError("checkout.paymentEmail", error, order.id);
  }
}
