import "server-only";

import { sendEmail } from "@/integrations/resend/client";
import { companyData } from "@/lib/constants";
import { getOrderAmountInGrosze } from "@/modules/orders/emailData";
import type { OrderWithId } from "@/modules/orders/schemas";
import { logError } from "@/server/errors";
import { redis } from "@/server/redis";
import UnappliedPayment, {
  type UnappliedPaymentReason,
} from "../emails/UnappliedPayment";

interface Payment {
  order: OrderWithId;
  sessionId: string;
  /** Transaction number at P24. */
  p24OrderId: number;
  /** Paid by the customer, in grosz. */
  amount: number;
}

/**
 * Tells the shop about money that belongs to no order, so a person can return it.
 * Never throws: a failed e-mail is logged and does not change the answer to P24. Returns false when it was not sent.
 */
export async function reportUnappliedPayment({
  order,
  sessionId,
  p24OrderId,
  amount,
  reason,
}: Payment & { reason: UnappliedPaymentReason }): Promise<boolean> {
  console.error(
    `P24 PAYMENT NOT APPLIED: order ${order.id}, session ${sessionId}, P24 order ${p24OrderId}, amount ${amount}: ${reason}, order is ${order.fulfillment?.status}`,
  );
  try {
    await sendEmail({
      to: companyData.email,
      subject: `Wpłata do wyjaśnienia: zamówienie #${order.number}`,
      react: UnappliedPayment({
        reason,
        orderId: order.id,
        orderNumber: order.number,
        orderStatus: order.fulfillment?.status,
        amountReceived: amount,
        amountDue: getOrderAmountInGrosze(order),
        p24OrderId,
      }),
    });
    return true;
  } catch (error) {
    logError("checkout.unappliedPaymentEmail", error, order.id);
    return false;
  }
}

const REPORTED_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * A payment with a wrong amount is refused, so nothing is saved in the order and P24 repeats the notification.
 * The Redis key keeps it to one e-mail; it is removed when the e-mail fails, so the next notification tries again.
 */
export async function reportMismatchedPayment(payment: Payment): Promise<void> {
  const key = `p24:mismatch-reported:${payment.sessionId}`;
  try {
    const isFirst = await redis.set(key, 1, {
      nx: true,
      ex: REPORTED_TTL_SECONDS,
    });
    if (!isFirst) return;
    const sent = await reportUnappliedPayment({
      ...payment,
      reason: "wrong amount",
    });
    if (!sent) await redis.del(key);
  } catch (error) {
    logError("checkout.reportMismatchedPayment", error, payment.order.id);
  }
}
