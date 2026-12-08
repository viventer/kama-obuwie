import {
  OrderTemplateName,
  sendOrderEmail,
} from "@/server-actions/emails/orderEmails";
import { EmailOrderDataSchema } from "@/firebase/schemas/ordersSchemas";
import { apiErrorResponse, apiResponse } from "@/server-actions/helpers";
import { NextRequest } from "next/server";
import { guardRoute } from "@/server-actions/auth/session";
import { z } from "zod";

const SendEmailPayloadSchema = z.object({
  templateName: z.enum([
    "orderCreated",
    "orderPaymentConfirmation",
    "orderSent",
    "orderCancelled",
  ] as const satisfies readonly OrderTemplateName[]),
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  emailOrderData: EmailOrderDataSchema,
});

export async function POST(request: NextRequest) {
  const denied = await guardRoute();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiErrorResponse("Nieprawidłowe dane emaila.", 400);
  }

  const parsed = SendEmailPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return apiErrorResponse("Nieprawidłowe dane emaila.", 400);
  }

  try {
    const response = await sendOrderEmail(parsed.data);
    return apiResponse("Email został wysłany.", 200, { response });
  } catch (err) {
    return apiErrorResponse("Błąd podczas wysyłania emaila.", 500);
  }
}
