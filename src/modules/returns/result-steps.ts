import type { StoreReturn } from "./schemas";

/**
 * FAILED can be repeated with "Ponów". CHECK: nobody knows whether it happened, so an employee has to look and it is
 * never repeated. SKIPPED: nothing goes back on stock.
 */
export type StepState = "OK" | "WAITING" | "FAILED" | "CHECK" | "SKIPPED";

export type ResultSteps = {
  money: StepState;
  stock: StepState;
  document: StepState;
  email: StepState;
};

/** An approval does not work on the stock longer than this, so later the stock step was interrupted. */
const STOCK_WAIT_MS = 5 * 60 * 1000;

/** The state of each step after an approval, read from the return. Null before the approval. */
export function getResultSteps(
  storeReturn: StoreReturn,
  now: Date,
): ResultSteps | null {
  const { refund, refundDocument, refundEmailSentAt } = storeReturn;
  if (!refund) return null;
  const paid = refund.status === "DONE";
  // The document and the e-mail say that the money was sent, so they wait for it. The stock does not.
  const afterMoney = (done: boolean): StepState =>
    done ? "OK" : paid ? "FAILED" : "WAITING";
  return {
    money: paid ? "OK" : refund.status === "PENDING" ? "WAITING" : "FAILED",
    stock: refund.lines.some(({ restock }) => restock > 0)
      ? getStockState(storeReturn, now)
      : "SKIPPED",
    document: afterMoney(Boolean(refundDocument)),
    email: afterMoney(Boolean(refundEmailSentAt)),
  };
}

function getStockState(
  { stockFailedLineIds, stockRestoredAt, stockRestoreStartedAt }: StoreReturn,
  now: Date,
): StepState {
  if (stockRestoredAt) return "OK";
  if (stockFailedLineIds?.length) return "FAILED";
  const startedAt = Date.parse(stockRestoreStartedAt ?? "");
  return now.getTime() - startedAt < STOCK_WAIT_MS ? "WAITING" : "CHECK";
}
