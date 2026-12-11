import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { RefundAttempt } from "./refund-attempt";

const CLOCK_DIFFERENCE_MS = 60_000;

type AllegroRefundDetails = {
  status: string;
  createdAt: string;
  totalValue: { amount: string };
};

export async function sendAllegroRefund(
  payment: { paymentId: string; allegroOrderId: string },
  { commandId, refund }: RefundAttempt,
): Promise<void> {
  await allegroRequest({
    method: "POST",
    path: "/payments/refunds",
    body: {
      payment: { id: payment.paymentId },
      order: { id: payment.allegroOrderId },
      commandId,
      reason: refund.reason,
      lineItems: refund.lineItems
        ?.filter(({ value }) => Number(value?.amount) > 0)
        .map(({ id, value }) => ({ id, type: "AMOUNT", value })),
      sellerComment: refund.sellerComment || undefined,
    },
    errorMessage: "Błąd podczas tworzenia zwrotu w Allegro",
  });
}

/** True when Allegro has the refund of an earlier attempt whose answer was lost. */
export async function hasAllegroRefund(
  paymentId: string,
  { startedAt, refund }: RefundAttempt,
): Promise<boolean> {
  const { refunds = [] } = await allegroRequest<{
    refunds?: AllegroRefundDetails[];
  }>({
    path: "/payments/refunds",
    query: { "payment.id": paymentId, limit: 100 },
    errorMessage: "Błąd podczas sprawdzania zwrotu w Allegro",
  });
  const earliest = Date.parse(startedAt) - CLOCK_DIFFERENCE_MS;
  return refunds.some(
    ({ status, createdAt, totalValue }) =>
      status !== "CANCELED" &&
      status !== "VALIDATE_FAILED" &&
      Date.parse(createdAt) >= earliest &&
      Number(totalValue.amount) === Number(refund.amount?.amount),
  );
}
