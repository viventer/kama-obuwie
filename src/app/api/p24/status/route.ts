import { NextRequest, NextResponse } from "next/server";
import {
  TransactionNotificationData,
  TransactionNotificationDataSchema,
} from "@/integrations/p24/schemas";
import {
  computeP24Sign,
  p24NotificationSignParams,
  p24SignsEqual,
} from "@/integrations/p24/sign";
import { verifyTransaction } from "@/modules/checkout/server/p24";
import {
  lookupP24Transaction,
  recordVerifiedPayment,
} from "@/modules/checkout/server/p24Internal";
import { getOrderAmountInGrosze } from "@/modules/orders/emailData";
import { Order, OrderWithId } from "@/modules/orders/schemas";
import { getP24Env } from "@/server/env";
import { getDocumentsFromAdminDB } from "@/server/firestore";

const status = (code: number) => new NextResponse(null, { status: code });

/** A 400 is logged with its reason only: never the body, the signature or customer data. */
function reject(reason: string, sessionId?: string): NextResponse {
  console.warn(
    `P24 status: rejected with 400: ${reason}${sessionId ? ` (session ${sessionId})` : ""}`,
  );
  return status(400);
}

function hasValidNotificationSign(
  notification: TransactionNotificationData,
  crc: string,
): boolean {
  const { sign, ...signed } = notification;
  const expected = computeP24Sign(p24NotificationSignParams(signed, crc));
  return p24SignsEqual(sign, expected);
}

/**
 * True when P24 has accepted the payment. If verify fails (timeout, lost response, already verified),
 * P24 may still have verified it, and P24 stops retrying the notification once it has,
 * so P24 itself is asked before answering 503.
 */
async function isPaymentVerified(
  notification: TransactionNotificationData,
  orderId: string,
): Promise<boolean> {
  try {
    const verification = await verifyTransaction({
      sessionId: notification.sessionId,
      amount: notification.amount,
      orderId: notification.orderId,
    });
    if (verification.status !== "success") {
      console.error(
        `P24 status: verify answered an unexpected status for order ${orderId}, session ${notification.sessionId}`,
      );
      return false;
    }
    return true;
  } catch (verificationError) {
    console.error(
      `P24 status: verify failed for order ${orderId}, session ${notification.sessionId}:`,
      verificationError,
    );
  }

  const payment = await lookupP24Transaction(
    notification.sessionId,
    notification.amount,
  );
  return payment.state === "verified";
}

export async function POST(request: NextRequest) {
  let crc: string;
  try {
    crc = getP24Env().P24_CRC;
  } catch (error) {
    console.error("P24 status:", error);
    return status(503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reject("body is not valid JSON");
  }
  const parsed = TransactionNotificationDataSchema.safeParse(body);
  if (!parsed.success) {
    const paths = parsed.error.issues.map(
      (issue) => issue.path.join(".") || "(root)",
    );
    const sessionId =
      typeof body === "object" &&
      body !== null &&
      "sessionId" in body &&
      typeof body.sessionId === "string"
        ? body.sessionId.slice(0, 100)
        : undefined;
    return reject(`invalid fields: ${paths.join(", ")}`, sessionId);
  }
  const notification = parsed.data;

  if (!hasValidNotificationSign(notification, crc)) {
    return reject("bad signature", notification.sessionId);
  }

  try {
    const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
      ref
        .where("P24SessionIds", "array-contains", notification.sessionId)
        .limit(1),
    );

    if (!orders || orders.length === 0) {
      return reject("no order has this session", notification.sessionId);
    }

    const order = orders[0] as OrderWithId;
    const transaction = order.P24Transactions?.find(
      (t) => t.sessionId === notification.sessionId,
    );

    if (!transaction) {
      return reject("transaction missing on the order", notification.sessionId);
    }

    if (transaction.status === "COMPLETED" || transaction.status === "FAILED") {
      return status(200);
    }

    // The amount must match both the stored transaction and the order.
    const expectedAmount = getOrderAmountInGrosze(order);
    if (
      transaction.amount !== notification.amount ||
      notification.amount !== expectedAmount
    ) {
      return reject(
        `amount ${notification.amount} does not match the order (${expectedAmount})`,
        notification.sessionId,
      );
    }

    // Anything but a verified payment leaves the transaction INITIATED and asks P24 to retry.
    if (!(await isPaymentVerified(notification, order.id))) {
      return status(503);
    }

    await recordVerifiedPayment(
      order.id,
      notification.sessionId,
      notification.orderId,
    );
    return status(200);
  } catch (error) {
    console.error("P24 notification handler error:", error);
    return status(503);
  }
}
