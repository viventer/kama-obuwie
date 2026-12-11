import {
  TransactionNotificationData,
  TransactionNotificationDataSchema,
} from "@/firebase/schemas/p24Schemas";
import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/firebase/firebaseAdmin";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { Order, OrderWithId } from "@/firebase/schemas/ordersSchemas";
import {
  computeP24Sign,
  p24NotificationSignParams,
  p24SignsEqual,
} from "@/helpers/p24Sign";
import { verifyTransaction } from "@/server-actions/p24";
import { sendOrderEmail } from "@/server-actions/emails/orderEmails";
import { reconcileOrderSale } from "@/server-actions/stats/salesStats";
import {
  getOrderAmountInGrosze,
  transformOrderToEmailOrderData,
} from "@/helpers/orders";
import { getCurrentDateTimeInPoland } from "@/helpers/datetime";

const status = (code: number) => new NextResponse(null, { status: code });

function hasValidNotificationSign(
  notification: TransactionNotificationData,
  crc: string,
): boolean {
  const { sign, ...signed } = notification;
  const expected = computeP24Sign(p24NotificationSignParams(signed, crc));
  return p24SignsEqual(sign, expected);
}

type PaymentRecord =
  | { kind: "ignored" }
  | { kind: "recorded"; order: OrderWithId; movedToNew: boolean };

/**
 * Re-reads the order inside a transaction and changes only this one P24 transaction.
 * An order that is no longer UNPAID (e.g. cancelled) is never moved to NEW.
 */
function recordPayment(
  orderId: string,
  sessionId: string,
  paid: boolean,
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
    const movedToNew =
      paid && !isRedundant && current.fulfillment?.status === "UNPAID";
    if (paid && !isRedundant && !movedToNew) {
      console.warn(
        `P24: payment for order ${orderId} arrived in status ${current.fulfillment?.status}; the order was not revived`,
      );
    }

    const patch: Partial<Order> = {
      P24Transactions: transactions.map((t) =>
        t.sessionId === sessionId
          ? { ...t, status: paid ? "COMPLETED" : "FAILED", isRedundant }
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
      movedToNew,
    };
  });
}

export async function POST(request: NextRequest) {
  const crc = process.env.P24_CRC;
  if (!crc) {
    console.error("P24 status: P24_CRC is not configured");
    return status(503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return status(400);
  }
  const parsed = TransactionNotificationDataSchema.safeParse(body);
  if (!parsed.success) {
    return status(400);
  }
  const notification = parsed.data;

  if (!hasValidNotificationSign(notification, crc)) {
    return status(400);
  }

  try {
    const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
      ref
        .where("P24SessionIds", "array-contains", notification.sessionId)
        .limit(1),
    );

    if (!orders || orders.length === 0) {
      return status(400);
    }

    const order = orders[0] as OrderWithId;
    const transaction = order.P24Transactions?.find(
      (t) => t.sessionId === notification.sessionId,
    );

    if (!transaction) {
      return status(400);
    }

    if (transaction.status === "COMPLETED" || transaction.status === "FAILED") {
      return status(200);
    }

    if (transaction.amount !== notification.amount) {
      return status(400);
    }

    // The amount must match the order, not only the stored transaction.
    const expectedAmount = getOrderAmountInGrosze(order);
    if (notification.amount !== expectedAmount) {
      console.error(
        `P24: amount mismatch for order ${order.id}: received ${notification.amount}, expected ${expectedAmount}`,
      );
      return status(400);
    }

    let verified: boolean;
    try {
      const verification = await verifyTransaction({
        sessionId: notification.sessionId,
        amount: notification.amount,
        orderId: notification.orderId,
      });
      verified = verification.status === "success";
    } catch (verificationError) {
      // P24 did not answer or verification threw. The transaction stays INITIATED
      // and the 503 makes Przelewy24 retry the notification.
      console.error(
        `P24: verification unavailable for order ${order.id}:`,
        verificationError,
      );
      return status(503);
    }

    const recorded = await recordPayment(
      order.id,
      notification.sessionId,
      verified,
    );

    if (recorded.kind === "recorded" && recorded.movedToNew) {
      await afterPaymentConfirmed(recorded.order);
    }

    return status(200);
  } catch (error) {
    console.error("P24 notification handler error:", error);
    return status(503);
  }
}

/** Runs only in the request that moved the order to NEW. Failures here never change the response. */
async function afterPaymentConfirmed(order: OrderWithId): Promise<void> {
  try {
    await reconcileOrderSale(order.id);
  } catch (error) {
    console.error(`P24: sales stats update failed for order ${order.id}:`, error);
  }

  try {
    await sendOrderEmail({
      templateName: "orderPaymentConfirmation",
      to: order.buyer.email,
      subject: `Potwierdzenie płatności za zamówienie #${order.number}`,
      emailOrderData: transformOrderToEmailOrderData(order),
    });
  } catch (error) {
    console.error(
      `P24: payment confirmation e-mail failed for order ${order.id}:`,
      error,
    );
  }
}
