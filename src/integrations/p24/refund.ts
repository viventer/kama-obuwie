import "server-only";

import { z } from "zod";
import { getP24Env } from "@/server/env";
import { assertGrosze, P24Error, p24Request, readTransaction } from "./client";
import { computeP24Sign, p24SignsEqual } from "./sign";

// Source: https://developers.przelewy24.pl (REST API, "Refunds"), read on 2026-12-19. Seen in the sandbox on that day,
// without a real refund:
// - P24 remembers `requestId` and `refundsUuid` also of a request it refused, and checks them before everything else. A
//   request that repeats either one answers "Request already exists" and moves no money, also sent at the same moment.
// - GET /refund/by/orderId answers 401 to our key for every order, also one of ours, while the same key may send a
//   refund. It looks like a right that P24 has to switch on, so a 401 must never be read as "no refunds".

const RefundResponseSchema = z.object({
  data: z.tuple([
    z.object({ status: z.boolean(), message: z.string().optional() }),
  ]),
});

const RefundListSchema = z.object({
  data: z.object({
    refunds: z.array(
      z.object({
        // A refund made by hand in the P24 panel may have none.
        requestId: z.string().nullish(),
        amount: z.number().int(),
        status: z.number().int(),
      }),
    ),
  }),
});

const RefundNotificationSchema = z.object({
  orderId: z.number().int().positive(),
  sessionId: z.string().min(1).max(100),
  merchantId: z.number().int(),
  refundsUuid: z.string().min(1).max(35),
  amount: z.number().int().positive(),
  currency: z.literal("PLN"),
  status: z.union([z.literal(0), z.literal(1)]),
  sign: z.string().min(1),
});

/**
 * The paid transaction of our session, or null when there is none to pay back. `returned` is status 3: P24 says that the
 * payment was returned, and its documentation does not say whether a partial refund is enough for that. Throws when P24
 * cannot be read.
 */
export async function findPaidTransaction(
  sessionId: string,
  amount: number,
): Promise<{ p24OrderId: number; returned: boolean } | null> {
  const data = await readTransaction(sessionId);
  if (data?.status !== 2 && data?.status !== 3) return null;
  if (
    data.sessionId !== sessionId ||
    data.currency !== "PLN" ||
    data.amount !== amount
  ) {
    throw new P24Error(
      `P24 refund: transaction details do not match session ${sessionId}`,
      200,
    );
  }
  return { p24OrderId: data.orderId, returned: data.status === 3 };
}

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
export async function refundTransaction({
  p24OrderId,
  sessionId,
  amount,
  requestId,
  refundsUuid,
  description,
}: P24RefundRequest): Promise<P24RefundResult> {
  assertGrosze(amount);
  try {
    const { data } = await p24Request(RefundResponseSchema, {
      method: "POST",
      path: "/transaction/refund",
      body: {
        requestId,
        refunds: [{ orderId: p24OrderId, sessionId, amount, description }],
        refundsUuid,
        urlStatus: `${getP24Env().NEXT_PUBLIC_BASE_URL}/api/p24/refund`,
      },
    });
    const [{ status, message }] = data;
    return status
      ? { status: "accepted" }
      : { status: "refused", reason: message ?? "no reason" };
  } catch (error) {
    // Without a reason it is not the documented refusal, so the result is not known.
    if (
      !(error instanceof P24Error) ||
      !error.reason ||
      (error.status !== 400 && error.status !== 409)
    ) {
      throw error;
    }
    return /already exists|concur+ent call/i.test(error.reason)
      ? { status: "exists" }
      : { status: "refused", reason: error.reason };
  }
}

export type P24Refund = {
  requestId: string;
  amount: number;
  /** 1 is done, 2 and 3 waiting, 4 rejected. The notification uses other numbers. */
  state: "done" | "waiting" | "rejected";
};

const REFUND_STATES: Record<number, P24Refund["state"]> = {
  1: "done",
  2: "waiting",
  3: "waiting",
  4: "rejected",
};

/**
 * GET /refund/by/orderId/{orderId}. Empty for 404: no refund. Refunds without a `requestId` are left out: they are not
 * ours. Throws P24Error when P24 cannot be read.
 */
export async function getRefunds(p24OrderId: number): Promise<P24Refund[]> {
  const path = `/refund/by/orderId/${p24OrderId}`;
  let refunds: z.output<typeof RefundListSchema>["data"]["refunds"];
  try {
    const { data } = await p24Request(RefundListSchema, {
      method: "GET",
      path,
    });
    refunds = data.refunds;
  } catch (error) {
    if (error instanceof P24Error && error.status === 404) return [];
    throw error;
  }
  return refunds.flatMap(({ requestId, amount, status }) => {
    if (!requestId) return [];
    const state = REFUND_STATES[status];
    if (!state) {
      throw new P24Error(`P24 GET ${path}: unknown status ${status}`, 200);
    }
    return { requestId, amount, state };
  });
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
  text: string,
  crc: string,
): ParsedRefundNotification {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, reason: "body is not valid JSON" };
  }
  const parsed = RefundNotificationSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map(
      (issue) => issue.path.join(".") || "(root)",
    );
    return { ok: false, reason: `invalid fields: ${fields.join(", ")}` };
  }

  const { sign, ...fields } = parsed.data;
  const { orderId, sessionId, refundsUuid, merchantId } = fields;
  const { amount, currency, status } = fields;
  // The order of the keys is a part of the signature.
  const expected = computeP24Sign({
    orderId,
    sessionId,
    refundsUuid,
    merchantId,
    amount,
    currency,
    status,
    crc,
  });
  if (!p24SignsEqual(sign, expected)) {
    return { ok: false, reason: "bad signature" };
  }
  return {
    ok: true,
    data: {
      p24OrderId: orderId,
      sessionId,
      refundsUuid,
      amount,
      state: status === 0 ? "done" : "rejected",
    },
  };
}
