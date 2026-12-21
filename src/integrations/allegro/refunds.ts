import "server-only";

import { z } from "zod";
import { readAllegro, readable } from "./customer-service";

// The refunds of a payment, for customer service. Sending a refund belongs to the returns module.

const MoneySchema = z.object({ amount: z.string(), currency: z.string() });

const PaymentRefundSchema = z.object({
  id: z.string(),
  /** NEW, VALIDATED, IN_PROGRESS, PARTIAL, SUCCESS, CANCELED, VALIDATE_FAILED */
  status: z.string(),
  createdAt: z.string(),
  /** With the delivery and the other parts. */
  totalValue: MoneySchema,
  lineItems: z
    .array(
      z.object({
        /** The id of the line item in the order. */
        id: z.string(),
        /** AMOUNT, QUANTITY */
        type: z.string().nullish(),
        /** Only QUANTITY. */
        quantity: z.number().nullish(),
        /** Only AMOUNT. */
        value: MoneySchema.nullish(),
      }),
    )
    .nullish(),
});
export type AllegroPaymentRefund = z.output<typeof PaymentRefundSchema>;

/** In these no money goes back. */
const NOT_MADE = ["CANCELED", "VALIDATE_FAILED"];

/**
 * The refunds ordered for a payment, without those that Allegro cancelled or refused. With `unreadable` above 0 the sum
 * is not known, so the caller must not say "no refund" or "partial refund".
 */
export async function fetchPaymentRefunds(
  paymentId: string,
): Promise<{ items: AllegroPaymentRefund[]; unreadable: number }> {
  const answer = await readAllegro(
    z.object({ refunds: z.array(z.unknown()).nullish() }),
    {
      path: "/payments/refunds",
      query: { "payment.id": paymentId, limit: 100 },
      errorMessage: "Błąd podczas pobierania zwrotów wpłaty",
      timeoutMs: 30_000,
    },
  );
  const { items, unreadable } = readable(
    PaymentRefundSchema,
    answer.refunds ?? [],
  );
  return {
    items: items.filter(({ status }) => !NOT_MADE.includes(status)),
    unreadable,
  };
}
