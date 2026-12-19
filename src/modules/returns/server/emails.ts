import "server-only";

import { toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import type { StoredStoreReturn } from "../schemas";

// F8 K2 writes the templates (`../emails`) and the bodies below with `sendEmail`. Every function throws when the e-mail
// was not sent: the caller decides what that means. No account number is ever passed here.

/** What every e-mail about a return shows. Amounts in grosze. */
export type ReturnEmail = {
  to: string;
  orderNumber: string;
  cashOnDelivery: boolean;
  items: {
    name: string;
    size: string | null;
    thumbnail: string;
    quantity: number;
    /** Of the whole line. */
    value: number;
  }[];
};

/** `amounts`: what the customer will get or got, from `suggestRefund` or from `refund` of the return. */
type Amounts = { products: number; delivery: number; total: number };
type Code = { code: string; codeExpiresAt: string };
/** When we got the statement: the law asks for a confirmation with its date and time (spec §7). */
type Statement = { submittedAt: string };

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

/** 1. The one-time link, valid for 30 minutes. */
export async function sendAccessLinkEmail(_email: {
  to: string;
  url: string;
}): Promise<void> {
  notSent("link");
}

/** 2. The return is submitted, with the code. */
export async function sendReturnCreatedEmail(
  _email: ReturnEmail & Amounts & Statement & Code,
): Promise<void> {
  notSent("created");
}

/** 3. The return is submitted, InPost gave no code yet. */
export async function sendReturnWithoutCodeEmail(
  _email: ReturnEmail & Amounts & Statement,
): Promise<void> {
  notSent("createdWithoutCode");
}

/** 4. Another code instead of the first one. */
export async function sendNewCodeEmail(
  _email: ReturnEmail & Amounts & Code,
): Promise<void> {
  notSent("newCode");
}

/** 5. Held: `text` is what the employee wants to explain. */
export async function sendReturnHeldEmail(
  _email: ReturnEmail & { text: string },
): Promise<void> {
  notSent("held");
}

/** 6. Rejected. `askAboutParcel` comes from `asksAboutParcel(reason)`. */
export async function sendReturnRejectedEmail(
  _email: ReturnEmail & { message: string; askAboutParcel: boolean },
): Promise<void> {
  notSent("rejected");
}

/** 7. The money was sent. */
export async function sendRefundedEmail(
  _email: ReturnEmail & Amounts,
): Promise<void> {
  notSent("refunded");
}

/** 8. The money was sent, but less. `total` is the sent amount, below products + delivery. */
export async function sendLoweredRefundEmail(
  _email: ReturnEmail & Amounts & { changeReason: string },
): Promise<void> {
  notSent("refundedLower");
}

/** Until K2 writes the e-mails: the other parts can work, and the log tells what would have been sent. */
function notSent(email: string): void {
  console.warn(`Not implemented: returns e-mail "${email}" was not sent`);
}
