import "server-only";

import { sendEmail } from "@/integrations/resend/client";
import { transformOrderToEmailOrderData } from "../emailData";
import OrderCancelled from "../emails/order/OrderCancelled";
import OrderCreated from "../emails/order/OrderCreated";
import OrderPaymentConfirmation from "../emails/order/OrderPaymentConfirmation";
import OrderSent from "../emails/order/OrderSent";
import type { OrderWithId } from "../schemas";

const emails = {
  orderCreated: {
    Template: OrderCreated,
    subject: () => "Potwierdzenie złożenia zamówienia",
  },
  orderPaymentConfirmation: {
    Template: OrderPaymentConfirmation,
    subject: (number: string) =>
      `Potwierdzenie płatności za zamówienie #${number}`,
  },
  orderSent: {
    Template: OrderSent,
    subject: (number: string) => `Twoje zamówienie #${number} zostało wysłane`,
  },
  orderCancelled: {
    Template: OrderCancelled,
    subject: (number: string) =>
      `Twoje zamówienie #${number} zostało anulowane`,
  },
};

/** Sends an e-mail about the order to its buyer. Throws when it was not sent: the caller decides what that means. */
export async function sendOrderEmail(
  email: keyof typeof emails,
  order: OrderWithId,
) {
  const { Template, subject } = emails[email];
  return sendEmail({
    to: order.buyer.email,
    subject: subject(order.number),
    react: Template({ emailOrderData: transformOrderToEmailOrderData(order) }),
  });
}
