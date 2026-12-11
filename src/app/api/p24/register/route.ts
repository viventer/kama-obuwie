import { NextRequest } from "next/server";
import { z } from "zod";
import { adminDB } from "@/firebase/firebaseAdmin";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import {
  Order,
  OrderWithId,
  P24Transaction,
} from "@/firebase/schemas/ordersSchemas";
import {
  RegisterTransactionData,
  RegisterTransactionDataSchema,
} from "@/firebase/schemas/p24Schemas";
import { getOrderAmountInGrosze } from "@/helpers/orders";
import { getP24Env } from "@/server/env";
import { apiErrorResponse, apiResponse } from "@/server-actions/helpers";
import { registerTransaction, verifyTransaction } from "@/server-actions/p24";
import {
  lookupP24Transaction,
  recordVerifiedPayment,
} from "@/server-actions/p24Internal";

// Amount and e-mail are taken from the order on the server; the client is not trusted.
const RegisterRequestSchema = z.object({
  orderId: z.string().min(1),
  channel: RegisterTransactionDataSchema.shape.channel,
});

const LOOKUP_TIMEOUT_MS = 5_000;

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
        const payment = await lookupP24Transaction(
          sessionId,
          amount,
          LOOKUP_TIMEOUT_MS,
        );
        if (payment.state === "unpaid") return false;
        p24OrderId = payment.orderId;
        if (payment.state === "unverified") {
          const verification = await verifyTransaction({
            sessionId,
            amount,
            orderId: p24OrderId,
          });
          if (verification.status !== "success") return false;
        }
      } catch (err) {
        console.error(
          `P24 register: could not check session ${sessionId} of order ${order.id}:`,
          err,
        );
        return false;
      }
      await recordVerifiedPayment(order.id, sessionId, p24OrderId);
      return true;
    }),
  );
  return outcomes.includes(true);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiErrorResponse("Nieprawidłowe dane żądania", 400);
  }

  const parsedBody = RegisterRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return apiErrorResponse("Nieprawidłowe dane żądania", 400);
  }
  const { orderId, channel } = parsedBody.data;

  let order: OrderWithId | null = null;

  try {
    const { data } = await getDocumentFromAdminDB<OrderWithId>(
      "orders",
      orderId,
    );
    order = data;
    if (!order) {
      throw new Error("Order not found");
    }
  } catch {
    return apiErrorResponse("Zamówienie o podanym id nie istnieje", 400, null, {
      step: "get_order",
    });
  }

  if (order.paymentType !== "P24") {
    return apiErrorResponse(
      "To zamówienie nie jest opłacane przez Przelewy24.",
      409,
    );
  }

  if (order.fulfillment?.status !== "UNPAID") {
    return apiErrorResponse("Zamówienie nie oczekuje na płatność.", 409);
  }

  try {
    if (await recordEarlierPayments(order)) {
      return apiErrorResponse(
        "To zamówienie zostało już opłacone. Odśwież stronę, aby zobaczyć jego status.",
        409,
      );
    }
  } catch {
    return apiErrorResponse(
      "Nie udało się potwierdzić wcześniejszej płatności. Spróbuj ponownie za chwilę.",
      503,
      null,
      { step: "earlier_payment" },
    );
  }

  const transactionData: Pick<
    RegisterTransactionData,
    "amount" | "email" | "channel"
  > = {
    amount: getOrderAmountInGrosze(order),
    email: order.buyer.email,
    channel,
  };

  let p24Response: {
    sessionId: string;
    token: string;
  } | null = null;
  try {
    p24Response = await registerTransaction(
      transactionData,
      orderId,
      order.number,
    );
  } catch (err) {
    console.error(
      `P24 register: registration failed for order ${orderId}:`,
      err,
    );
    return apiErrorResponse(
      "Nie udało się zarejestrować transakcji",
      500,
      null,
      {
        step: "transaction_registration",
      },
    );
  }

  const newTransaction: P24Transaction = {
    sessionId: p24Response.sessionId,
    amount: transactionData.amount,
    status: "INITIATED",
  };

  // The order may have changed during the call to P24, so it is re-read here
  // and only this one transaction is appended.
  const orderRef = adminDB.collection("orders").doc(orderId);
  try {
    const stillUnpaid = await adminDB.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      const current = snapshot.data() as Order | undefined;
      if (current?.fulfillment?.status !== "UNPAID") {
        return false;
      }
      transaction.update(orderRef, {
        P24Transactions: [...(current.P24Transactions || []), newTransaction],
        P24SessionIds: [
          ...(current.P24SessionIds || []),
          newTransaction.sessionId,
        ],
      });
      return true;
    });
    if (!stillUnpaid) {
      return apiErrorResponse("Zamówienie nie oczekuje na płatność.", 409);
    }
  } catch (err) {
    console.error(
      `P24 register: order update failed for order ${orderId}:`,
      err,
    );
    return apiErrorResponse(
      "Nie udało się zaktualizować zamówienia o dane transakcji",
      500,
      null,
      {
        step: "order_update",
      },
    );
  }

  return apiResponse("Transakcja zarejestrowana pomyślnie.", 200, {
    url: `${getP24Env().NEXT_PUBLIC_P24_BASE_URL}/trnRequest/${p24Response.token}`,
  });
}
