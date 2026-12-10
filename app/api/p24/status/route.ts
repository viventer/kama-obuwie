import { TransactionNotificationData } from "@/firebase/schemas/p24Schemas";
import { NextRequest, NextResponse } from "next/server";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { Order, OrderWithId } from "@/firebase/schemas/ordersSchemas";
import {
  computeP24Sign,
  p24NotificationSignParams,
  p24SignsEqual,
} from "@/helpers/p24Sign";
import { verifyTransaction } from "@/server-actions/p24";
import { updateOrder } from "@/server-actions/orders/orders";
import { sendOrderEmail } from "@/server-actions/emails/orderEmails";
import {
  getOrderAmountInGrosze,
  transformOrderToEmailOrderData,
} from "@/helpers/orders";
import { getCurrentDateTimeInPoland } from "@/helpers/datetime";

function hasValidNotificationSign(
  notification: TransactionNotificationData,
): boolean {
  if (
    !notification.sign ||
    !notification.sessionId ||
    notification.amount == null ||
    notification.orderId == null
  ) {
    return false;
  }

  const expected = computeP24Sign(
    p24NotificationSignParams(
      {
        merchantId: notification.merchantId,
        posId: notification.posId,
        sessionId: notification.sessionId,
        amount: notification.amount,
        originAmount: notification.originAmount,
        currency: notification.currency,
        orderId: notification.orderId,
        methodId: notification.methodId,
        statement: notification.statement,
      },
      process.env.P24_CRC ?? "",
    ),
  );

  return p24SignsEqual(notification.sign, expected);
}

export async function POST(request: NextRequest) {
  console.log("P24 status GET received");
  try {
    const notification: TransactionNotificationData = await request.json();

    if (
      !notification.sessionId ||
      !notification.amount ||
      !notification.orderId
    ) {
      return new NextResponse(null, { status: 400 });
    }

    if (!hasValidNotificationSign(notification)) {
      return new NextResponse(null, { status: 400 });
    }

    const orders = await getDocumentsFromAdminDB<Order>("orders", (ref) =>
      ref
        .where("P24SessionIds", "array-contains", notification.sessionId)
        .limit(1)
    );

    console.log("Found orders for P24 notification:", orders);

    if (!orders || orders.length === 0) {
      return new NextResponse(null, { status: 400 });
    }

    const order = orders[0] as OrderWithId;
    const transaction = order.P24Transactions?.find(
      (transaction) => transaction.sessionId === notification.sessionId
    );

    if (!transaction) {
      return new NextResponse(null, { status: 400 });
    }

    if (transaction.status === "COMPLETED" || transaction.status === "FAILED") {
      return new NextResponse(null, { status: 200 });
    }

    if (transaction?.amount !== notification.amount) {
      return new NextResponse(null, { status: 400 });
    }

    // Kwota z powiadomienia musi zgadzać się z kwotą zamówienia (nie tylko z zapisaną transakcją)
    const expectedAmount = getOrderAmountInGrosze(order);
    if (notification.amount !== expectedAmount) {
      console.error(
        `P24: niezgodna kwota dla zamówienia ${order.id}: otrzymano ${notification.amount}, oczekiwano ${expectedAmount}`
      );
      return new NextResponse(null, { status: 400 });
    }

    const isRedundant = order.P24Transactions?.some(
      (t) => t.status === "COMPLETED"
    );

    try {
      const verificationResult = await verifyTransaction({
        sessionId: notification.sessionId,
        amount: notification.amount,
        orderId: notification.orderId,
      });

      if (verificationResult.status === "success") {
        const updateData: Partial<Order> = {
          P24Transactions: order.P24Transactions!.map((t) =>
            t.sessionId === notification.sessionId
              ? { ...t, status: "COMPLETED", isRedundant }
              : t
          ),
          updatedAt: getCurrentDateTimeInPoland(),
        };

        if (!isRedundant) {
          updateData.fulfillment = {
            status: "NEW",
          };
        }

        await updateOrder(order.id, updateData);
        await sendOrderEmail({
          templateName: "orderPaymentConfirmation",
          to: order.buyer.email,
          subject: `Potwierdzenie płatności za zamówienie #${order.number}`,
          emailOrderData: transformOrderToEmailOrderData({
            ...order,
            fulfillment: {
              status: "NEW",
            },
          }),
        });
      } else {
        await updateOrder(order.id, {
          P24Transactions: order.P24Transactions!.map((t) =>
            t.sessionId === notification.sessionId
              ? { ...t, status: "FAILED", isRedundant }
              : t
          ),
          updatedAt: getCurrentDateTimeInPoland(),
        });
      }
    } catch (verificationError) {
      // P24 nie odpowiedział albo weryfikacja rzuciła. Zostawiamy INITIATED i
      // zwracamy błąd, żeby Przelewy24 ponowiły powiadomienie.
      console.error("P24 verification unavailable:", verificationError);
      return new NextResponse(null, { status: 503 });
    }

    return new NextResponse(null, { status: 200 });
  } catch (error) {
    console.error("P24 notification handler error:", error);
    return new NextResponse(null, { status: 200 });
  }
}
