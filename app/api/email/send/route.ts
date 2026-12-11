import {
  OrderTemplateName,
  sendOrderEmail,
} from "@/server-actions/emails/orderEmails";
import { OrderWithId } from "@/firebase/schemas/ordersSchemas";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import { transformOrderToEmailOrderData } from "@/helpers/orders";
import { apiErrorResponse, apiResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";
import { z } from "zod";

// Klient podaje tylko id zamówienia i szablon - odbiorca, temat i treść
// pochodzą z zapisanego zamówienia.
const SendEmailRequestSchema = z.object({
  orderId: z.string().min(1),
  templateName: z.enum([
    "orderCreated",
    "orderPaymentConfirmation",
    "orderSent",
    "orderCancelled",
  ] as const satisfies readonly OrderTemplateName[]),
});

const subjectByTemplate: Record<
  OrderTemplateName,
  (orderNumber: string) => string
> = {
  orderCreated: () => "Potwierdzenie złożenia zamówienia",
  orderPaymentConfirmation: (n) =>
    `Potwierdzenie płatności za zamówienie #${n}`,
  orderSent: (n) => `Twoje zamówienie #${n} zostało wysłane`,
  orderCancelled: (n) => `Twoje zamówienie #${n} zostało anulowane`,
};

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiErrorResponse("Nieprawidłowe dane emaila.", 400);
  }

  const parsed = SendEmailRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiErrorResponse("Nieprawidłowe dane emaila.", 400);
  }
  const { orderId, templateName } = parsed.data;

  const { data: order } = await getDocumentFromAdminDB<OrderWithId>(
    "orders",
    orderId,
  );
  if (!order) {
    return apiErrorResponse("Zamówienie nie istnieje.", 404);
  }

  try {
    const response = await sendOrderEmail({
      templateName,
      to: order.buyer.email,
      subject: subjectByTemplate[templateName](order.number),
      emailOrderData: transformOrderToEmailOrderData(order),
    });
    return apiResponse("Email został wysłany.", 200, { response });
  } catch (err) {
    return apiErrorResponse("Błąd podczas wysyłania emaila.", 500);
  }
}
