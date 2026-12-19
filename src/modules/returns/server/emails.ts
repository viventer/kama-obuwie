import "server-only";

import { sendEmail } from "@/integrations/resend/client";
import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { composeEmail } from "../emails";
import type { EmailName, EmailProps, ReturnEmail } from "../emails/types";
import type { StoredStoreReturn } from "../schemas";

// The wordings are in `../emails`. Every function here throws when the e-mail was not sent: the caller decides what
// that means. No account number is ever passed here.

export type { ReturnEmail };

/** The shoes are the ones from the report, or the ones that came back once the refund is approved. */
export function buildReturnEmail(
  { customer, orderNumber, items, refund }: StoredStoreReturn,
  order: Pick<StoredOrder, "lineItems" | "paymentType">,
): ReturnEmail {
  return {
    to: customer.email,
    orderNumber,
    cashOnDelivery: order.paymentType === "COD",
    items: (refund?.lines ?? items).flatMap(({ lineItemId, quantity }) => {
      const line = order.lineItems.find(({ id }) => id === lineItemId);
      if (!line) return [];
      const { name, signature, size, thumbnail } = line.offer;
      return {
        name: name ?? signature,
        size,
        thumbnail,
        quantity,
        value: toGrosze(line.price.amount) * quantity,
      };
    }),
  };
}

async function send<N extends EmailName>(
  name: N,
  email: EmailProps[N],
): Promise<void> {
  const { subject, react } = composeEmail(name, email);
  await sendEmail({ to: email.to, subject, react });
}

/** 1. The one-time link, valid for 30 minutes. */
export const sendAccessLinkEmail = (email: EmailProps["link"]) =>
  send("link", email);

/** 2. The return is submitted, with the code. */
export const sendReturnCreatedEmail = (email: EmailProps["created"]) =>
  send("created", email);

/** 3. The return is submitted, InPost gave no code yet. */
export const sendReturnWithoutCodeEmail = (
  email: EmailProps["createdWithoutCode"],
) => send("createdWithoutCode", email);

/** 4. Another code instead of the first one. */
export const sendNewCodeEmail = (email: EmailProps["newCode"]) =>
  send("newCode", email);

/** 5. Held: `text` is what the employee wants to explain. */
export const sendReturnHeldEmail = (email: EmailProps["held"]) =>
  send("held", email);

/** 6. Rejected. `askAboutParcel` comes from `asksAboutParcel(reason)`. */
export const sendReturnRejectedEmail = (email: EmailProps["rejected"]) =>
  send("rejected", email);

/** 7. The money was sent. */
export const sendRefundedEmail = (email: EmailProps["refunded"]) =>
  send("refunded", email);

/** 8. The money was sent, but less. `total` is the sent amount, below products + delivery. */
export const sendLoweredRefundEmail = (email: EmailProps["refundedLower"]) =>
  send("refundedLower", email);
