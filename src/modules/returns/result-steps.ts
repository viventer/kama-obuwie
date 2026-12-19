import type { StoreReturn } from "./schemas";

/** SKIPPED: nothing goes back on stock. */
export type StepState = "OK" | "WAITING" | "FAILED" | "SKIPPED";

export type ResultSteps = {
  money: StepState;
  stock: StepState;
  document: StepState;
  email: StepState;
};

/** The state of each step after an approval, read from the return. Null before the approval. */
export function getResultSteps({
  refund,
  stockRestoredAt,
  refundDocument,
  refundEmailSentAt,
}: StoreReturn): ResultSteps | null {
  if (!refund) return null;
  const paid = refund.status === "DONE";
  // The document and the e-mail say that the money was sent, so they wait for it. The stock does not.
  const afterMoney = (done: boolean): StepState =>
    done ? "OK" : paid ? "FAILED" : "WAITING";
  return {
    money: paid ? "OK" : refund.status === "PENDING" ? "WAITING" : "FAILED",
    stock: !refund.lines.some(({ restock }) => restock > 0)
      ? "SKIPPED"
      : stockRestoredAt
        ? "OK"
        : "FAILED",
    document: afterMoney(Boolean(refundDocument)),
    email: afterMoney(Boolean(refundEmailSentAt)),
  };
}
