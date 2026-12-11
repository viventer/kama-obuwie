import "server-only";

import { adminDB } from "@/firebase/firebaseAdmin";
import { Order, OrderWithId } from "@/firebase/schemas/ordersSchemas";
import { TransactionBySessionIdResponseSchema } from "@/firebase/schemas/p24Schemas";
import { getCurrentDateTimeInPoland } from "@/helpers/datetime";
import { transformOrderToEmailOrderData } from "@/helpers/orders";
import { sendOrderEmail } from "@/server-actions/emails/orderEmails";
import { handleP24ApiError } from "@/server-actions/errorHandlers";
import { reconcileOrderSale } from "@/server-actions/stats/salesStats";
import axios from "axios";

export const P24_TIMEOUT_MS = 10_000;

// Read per call, so the int tests can point the module at a local server and set their own CRC.
export function getP24Env() {
  return {
    merchantId: process.env.P24_MERCHANT_ID!,
    crc: process.env.P24_CRC!,
    baseUrl: process.env.NEXT_PUBLIC_P24_API_BASE_URL!,
    apiKey: process.env.P24_API_KEY!,
    appBaseUrl: process.env.NEXT_PUBLIC_BASE_URL!,
  };
}

export function getP24Headers() {
  const { merchantId, apiKey } = getP24Env();
  const credentials = Buffer.from(`${merchantId}:${apiKey}`).toString("base64");

  return {
    "Content-Type": "application/json",
    Authorization: `Basic ${credentials}`,
  };
}

export type P24Payment =
  | { state: "unpaid" }
  | { state: "verified" | "unverified"; orderId: number };

/**
 * Reads the transaction at P24 by our session id.
 * "verified" is status 2 and "unverified" is status 1 (paid, waiting for our verify);
 * both require the same session, amount and currency. Throws when P24 cannot be read.
 * P24 answers 404 for a session the customer has not opened yet (checked in the sandbox): that is "unpaid".
 */
export async function lookupP24Transaction(
  sessionId: string,
  amount: number,
  timeoutMs: number = P24_TIMEOUT_MS,
): Promise<P24Payment> {
  const { baseUrl } = getP24Env();
  let body: unknown;
  try {
    const response = await axios.get(
      `${baseUrl}/transaction/by/sessionId/${encodeURIComponent(sessionId)}`,
      {
        headers: getP24Headers(),
        timeout: timeoutMs,
        validateStatus: (code) => code === 200 || code === 404,
      },
    );
    if (response.status === 404) return { state: "unpaid" };
    body = response.data;
  } catch (err) {
    handleP24ApiError(
      err,
      "Error while reading the transaction in Przelewy24.",
    );
  }

  const { data } = TransactionBySessionIdResponseSchema.parse(body);
  if (data.status !== 1 && data.status !== 2) {
    return { state: "unpaid" };
  }
  if (
    data.sessionId !== sessionId ||
    data.amount !== amount ||
    data.currency !== "PLN"
  ) {
    throw new Error(
      `P24 lookup: transaction details do not match session ${sessionId}`,
    );
  }
  return {
    orderId: data.orderId,
    state: data.status === 2 ? "verified" : "unverified",
  };
}

/**
 * The one place that learns a payment could not be applied to its order
 * (the order is no longer UNPAID, or a second payment arrived). Add owner alerting here.
 */
function reportUnappliedPayment(
  orderId: string,
  sessionId: string,
  reason: string,
): void {
  console.error(
    `P24 PAYMENT NOT APPLIED: order ${orderId}, session ${sessionId}: ${reason}`,
  );
}

type PaymentRecord =
  | { kind: "ignored" }
  | {
      kind: "recorded";
      order: OrderWithId;
      movedToNew: boolean;
      unappliedReason: string | null;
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
    const unappliedReason = movedToNew
      ? null
      : isRedundant
        ? "redundant second payment"
        : `order is ${current.fulfillment?.status}`;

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
      movedToNew,
      unappliedReason,
    };
  });
}

/**
 * Records a payment that P24 has verified. Shared by the status webhook and the register route,
 * and idempotent per session: only the call that moves the order to NEW counts the sale and sends the e-mail.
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

  if (record.unappliedReason) {
    reportUnappliedPayment(orderId, sessionId, record.unappliedReason);
  }
  if (record.movedToNew) {
    await afterPaymentConfirmed(record.order);
  }
}

/** Runs only in the request that moved the order to NEW. Failures here never change the response. */
async function afterPaymentConfirmed(order: OrderWithId): Promise<void> {
  try {
    await reconcileOrderSale(order.id);
  } catch (error) {
    console.error(
      `P24: sales stats update failed for order ${order.id}:`,
      error,
    );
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
