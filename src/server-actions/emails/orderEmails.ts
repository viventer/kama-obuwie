"use server";

import { CreateEmailResponseSuccess, Resend } from "resend";
import OrderCancelled from "@/components/store/emails/order/OrderCancelled";
import OrderCreated from "@/components/store/emails/order/OrderCreated";
import OrderPaymentConfirmation from "@/components/store/emails/order/OrderPaymentConfirmation";
import OrderSent from "@/components/store/emails/order/OrderSent";
import { EmailOrderData } from "@/firebase/schemas/ordersSchemas";
import { publicEnv } from "@/lib/public-env";
import { getResendEnv } from "@/server/env";

let resendClient: Resend | undefined;

// Created on first use, so a build does not need the Resend key.
function getResend(): Resend {
  resendClient ??= new Resend(getResendEnv().RESEND_API_KEY);
  return resendClient;
}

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
  const isProduction = publicEnv.nodeEnv === "production";

  try {
    const { data, error } = await getResend().emails.send({
      from: isProduction
        ? "kama-obuwie.pl <email@powiadomienia.kama-obuwie.pl>"
        : "dev-kama <onboarding@resend.dev>",
      to: isProduction
        ? [to]
        : [
            getResendEnv().EMAIL_NONPROD_RECIPIENT ??
              "studio.codebucket@gmail.com",
          ],
      subject: subject,
      react: emailTemplates[templateName]({ emailOrderData }),
    });

    if (error) {
      console.error("Błąd podczas wysyłania emaila:", error);
      throw new Error("Błąd podczas wysyłania emaila");
    }

    return data;
  } catch (err) {
    console.error("Nieoczekiwany błąd podczas wysyłania emaila:", err);
    throw new Error("Błąd podczas wysyłania emaila");
  }
}
