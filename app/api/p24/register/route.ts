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
import { z } from "zod";
import { apiErrorResponse, apiResponse } from "@/server-actions/helpers";
import { updateOrder } from "@/server-actions/orders/orders";
import { registerTransaction } from "@/server-actions/p24";
import { NextRequest } from "next/server";
import { getDocumentFromAdminDB } from "@/firebase/getters";

// Kwota i email są ustalane po stronie serwera na podstawie zamówienia - nie ufamy klientowi.
const RegisterRequestSchema = z.object({
  orderId: z.string().min(1),
  channel: RegisterTransactionDataSchema.shape.channel,
});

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
      orderId
    );
    order = data;
    if (!order) {
      throw new Error("Zamówienie nie istnieje");
    }
  } catch (err) {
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
      order.number
    );
  } catch (err: any) {
    return apiErrorResponse(
      "Nie udało się zarejestrować transakcji",
      500,
      null,
      {
        step: "transaction_registration",
      }
    );
  }

  try {
    const newTransaction: P24Transaction = {
      sessionId: p24Response.sessionId,
      amount: transactionData.amount,
      status: "INITIATED",
    };

    const updatedTransactions = [
      ...(order.P24Transactions || []),
      newTransaction,
    ];

    const updatedSessionIds = [
      ...(order.P24SessionIds || []),
      p24Response.sessionId,
    ];

    await updateOrder(orderId, {
      P24Transactions: updatedTransactions,
      P24SessionIds: updatedSessionIds,
    });
  } catch (err) {
    return apiErrorResponse(
      "Nie udało się zaktualizować zamówienia o dane transakcji",
      500,
      null,
      {
        step: "order_update",
      }
    );
  }

  return apiResponse("Transakcja zarejestrowana pomyślnie.", 200, {
    url: `${process.env.NEXT_PUBLIC_P24_BASE_URL}/trnRequest/${p24Response.token}`,
  });
}
