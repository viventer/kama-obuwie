import { z } from "zod";

/** The statuses of spec §3.4. Allegro returns are mapped to the same list in the panel table. */
export const StoreReturnStatusSchema = z.enum([
  "CREATED",
  "SENT",
  "DELIVERED",
  "REFUND_PENDING",
  "DONE",
  "HELD",
  "REJECTED",
  "EXPIRED",
  "NEEDS_CHECK",
]);

export type StoreReturnStatus = z.infer<typeof StoreReturnStatusSchema>;

export const STORE_RETURN_STATUS_LABELS: Record<StoreReturnStatus, string> = {
  CREATED: "Utworzony",
  SENT: "Nadany",
  DELIVERED: "Dostarczony",
  REFUND_PENDING: "Zwrot wpłaty w toku",
  DONE: "Zakończony",
  HELD: "Wstrzymany",
  REJECTED: "Odrzucony",
  EXPIRED: "Wygasł",
  NEEDS_CHECK: "Wymaga sprawdzenia",
};

/**
 * Why a return is in NEEDS_CHECK. It decides which way out is allowed.
 * NO_CODE: InPost gave no code. REFUND_UNKNOWN: P24 did not answer. REFUND_REFUSED: P24 refused, no money moved.
 */
export const ReturnProblemSchema = z.enum([
  "NO_CODE",
  "REFUND_UNKNOWN",
  "REFUND_REFUSED",
]);

export type ReturnProblem = z.infer<typeof ReturnProblemSchema>;

export type ReturnState = {
  status: StoreReturnStatus;
  /** Set only in NEEDS_CHECK. */
  problem?: ReturnProblem | null;
};

/** What an employee can decide about a parcel. REFUND_PENDING is for P24, DONE for cash on delivery. */
const DECISIONS = ["REFUND_PENDING", "DONE", "HELD", "REJECTED"] as const;

const NEXT: Record<
  Exclude<StoreReturnStatus, "NEEDS_CHECK"> | ReturnProblem,
  readonly StoreReturnStatus[]
> = {
  // CREATED again is a new code. The decisions are for "Mam tę paczkę u siebie", before InPost reports the parcel.
  CREATED: ["CREATED", "SENT", "DELIVERED", "EXPIRED", ...DECISIONS],
  SENT: ["DELIVERED", ...DECISIONS],
  DELIVERED: DECISIONS,
  HELD: ["REFUND_PENDING", "DONE", "REJECTED"],
  REFUND_PENDING: ["DONE", "NEEDS_CHECK"],
  EXPIRED: ["CREATED"],
  DONE: [],
  REJECTED: [],
  NO_CODE: ["CREATED"],
  REFUND_UNKNOWN: ["DONE", "REFUND_PENDING", "NEEDS_CHECK"],
  REFUND_REFUSED: ["REFUND_PENDING"],
};

/** Whether a return may go from one state to the other. The only list of allowed changes of status. */
export function canChangeStatus(from: ReturnState, to: ReturnState): boolean {
  if ((to.status === "NEEDS_CHECK") !== Boolean(to.problem)) return false;
  // A return is stored without a code before InPost is asked, so nothing ever goes back to NO_CODE.
  if (to.problem === "NO_CODE") return false;
  const key = from.status === "NEEDS_CHECK" ? from.problem : from.status;
  return key ? NEXT[key].includes(to.status) : false;
}
