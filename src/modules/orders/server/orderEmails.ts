import "server-only";

import type { CreateEmailResponseSuccess } from "resend";
import { sendEmail } from "@/integrations/resend/client";
import { logError } from "@/server/errors";
import OrderCancelled from "../emails/order/OrderCancelled";
import OrderCreated from "../emails/order/OrderCreated";
import OrderPaymentConfirmation from "../emails/order/OrderPaymentConfirmation";
import OrderSent from "../emails/order/OrderSent";
import { EmailOrderData } from "../schemas";

const emailTemplates = {
  orderCreated: OrderCreated,
  orderPaymentConfirmation: OrderPaymentConfirmation,
  orderSent: OrderSent,
  orderCancelled: OrderCancelled,
};

export type OrderTemplateName = keyof typeof emailTemplates;

export type SendOrderEmailPayload = {
  templateName: OrderTemplateName;
  to: string;
  subject: string;
  emailOrderData: EmailOrderData;
};

export async function sendOrderEmail({
  templateName,
  to,
  subject,
  emailOrderData,
}: SendOrderEmailPayload): Promise<CreateEmailResponseSuccess> {
  try {
    return await sendEmail({
      to,
      subject,
      react: emailTemplates[templateName]({ emailOrderData }),
    });
  } catch (error) {
    logError("orders.sendOrderEmail", error);
    throw new Error("Błąd podczas wysyłania emaila");
  }
}
