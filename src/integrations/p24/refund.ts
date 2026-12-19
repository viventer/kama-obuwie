import "server-only";

// F8 Z2 writes the bodies and the Zod schemas of the answers. Export `p24Request` from `client.ts` for them, and let
// `errorText` there read an `error` that is a list: a 409 gives the reason only in `error[].message`.
// Source: https://developers.przelewy24.pl (REST API, "Refunds"), read on 2026-12-19. Not tried in the sandbox.

export type P24RefundRequest = {
  /** Transaction number at P24, not our order. */
  p24OrderId: number;
  sessionId: string;
  /** In grosze. */
  amount: number;
  /** At most 45 characters. */
  requestId: string;
  /** At most 35 characters, so a UUID goes without dashes. The notification carries it back, signed. */
  refundsUuid: string;
  /** At most 35 characters, e.g. "Zwrot K7MPX24". */
  description: string;
};

export type P24RefundResult =
  /** P24 took the order. The money is confirmed only by the notification or by `getRefunds`. */
  | { status: "accepted" }
  /** P24 has this request already, so the first one arrived. Not a refusal and not a result: ask `getRefunds`. */
  | { status: "exists" }
  /** No money moves. `reason` is the text of P24, in English, for the log and for the Polish one in the panel. */
  | { status: "refused"; reason: string };

/**
 * POST /transaction/refund: `{ requestId, refunds: [{ orderId, sessionId, amount, description }], refundsUuid,
 * urlStatus }`, no `sign`. 201 answers with `data[].status` true or false. Refusals: 400 (`error` is a text) and 409
 * (`error` is a list), e.g. "Insufficient funds available" or "The amount of refund exceeds available amount for the
 * transaction". `urlStatus` is `${NEXT_PUBLIC_BASE_URL}/api/p24/refund`. Two texts of a 400 are "exists", not "refused":
 * "Request already exists" and "Concurent call" (their spelling).
 * Throws P24Error when the result is not known: no answer, 5xx or an unexpected body.
 */
export async function refundTransaction(
  _request: P24RefundRequest,
): Promise<P24RefundResult> {
  throw new Error("Not implemented: p24.refundTransaction");
}

export type P24Refund = {
  requestId: string;
  amount: number;
  /** 1 is done, 2 and 3 waiting, 4 rejected. The notification uses other numbers. */
  state: "done" | "waiting" | "rejected";
};

/** GET /refund/by/orderId/{orderId}. Empty for 404: no refund. Throws P24Error when P24 cannot be read. */
export async function getRefunds(_p24OrderId: number): Promise<P24Refund[]> {
  throw new Error("Not implemented: p24.getRefunds");
}

/** The fields of the notification we use. `status` 0 is done and 1 rejected. */
export type P24RefundNotification = {
  p24OrderId: number;
  sessionId: string;
  refundsUuid: string;
  amount: number;
  state: "done" | "rejected";
};

type ParsedRefundNotification =
  | { ok: true; data: P24RefundNotification }
  | { ok: false; reason: string };

/**
 * Checks the shape and the signature, like `parseP24Notification`. The body is `{ orderId, sessionId, merchantId,
 * requestId, refundsUuid, amount, currency, timestamp, status, sign }`, and `sign` is `computeP24Sign` of `orderId`,
 * `sessionId`, `refundsUuid`, `merchantId`, `amount`, `currency`, `status`, `crc`, in this order. `requestId` is not
 * signed, so nothing may depend on it. The reason names fields, never their values.
 */
export function parseP24RefundNotification(
  _text: string,
  _crc: string,
): ParsedRefundNotification {
  throw new Error("Not implemented: p24.parseRefundNotification");
}
