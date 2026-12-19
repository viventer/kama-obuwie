import { POST as refundPost } from "@/app/api/p24/refund/route";
import { POST as registerPost } from "@/app/api/p24/register/route";
import { POST as statusPost } from "@/app/api/p24/status/route";
import {
  computeP24Sign,
  p24NotificationSignParams,
} from "@/integrations/p24/sign";
import {
  callRoute,
  type RouteHandler,
  type RouteResult,
} from "../support/route";

export interface P24Notification {
  merchantId: number;
  posId: number;
  sessionId: string;
  amount: number;
  originAmount: number;
  currency: string;
  orderId: number;
  methodId: number;
  statement: string;
  sign: string;
}

/**
 * The int layer forbids real P24_* variables, so the driver sets its own test
 * credentials. The app reads them per call, so setting them here is early enough.
 */
const TEST_P24_CRC = "int-test-crc";
process.env.P24_CRC = TEST_P24_CRC;
process.env.P24_MERCHANT_ID = "1";
process.env.P24_API_KEY = "int-test-api-key";

/** P24 notification sign computed with the driver's test CRC. */
export function notificationSign(input: Omit<P24Notification, "sign">): string {
  return computeP24Sign(p24NotificationSignParams(input, TEST_P24_CRC));
}

export const P24_ORDER_ID = 424242;

export function notificationFields(sessionId: string, amount: number) {
  return {
    merchantId: 1,
    posId: 1,
    sessionId,
    amount,
    originAmount: amount,
    currency: "PLN",
    orderId: P24_ORDER_ID,
    methodId: 1,
    statement: "test",
  };
}

/** A notification as P24 sends it, signed with the test CRC unless `sign` is given. */
export function notification(
  sessionId: string,
  amount: number,
  sign?: string,
): P24Notification {
  const fields = notificationFields(sessionId, amount);
  return { ...fields, sign: sign ?? notificationSign(fields) };
}

export function postP24Status(body: P24Notification): Promise<RouteResult> {
  return callRoute(statusPost as RouteHandler, {
    method: "POST",
    path: "/api/p24/status",
    body,
  });
}

export function postP24Register(body: {
  orderId: string;
}): Promise<RouteResult> {
  return callRoute(registerPost as RouteHandler, {
    method: "POST",
    path: "/api/p24/register",
    body,
  });
}

/**
 * A notification about a refund as P24 sends it, signed with the test CRC. `status` 0 is done and 1 rejected. The fields
 * and the order of the signature are in `src/integrations/p24/refund.ts`.
 */
export function refundNotification(refund: {
  requestId: string;
  refundsUuid: string;
  sessionId: string;
  amount: number;
  status: 0 | 1;
  orderId?: number;
}) {
  const { requestId, refundsUuid, sessionId, amount, status } = refund;
  const orderId = refund.orderId ?? P24_ORDER_ID;
  const sign = computeP24Sign({
    orderId,
    sessionId,
    refundsUuid,
    merchantId: 1,
    amount,
    currency: "PLN",
    status,
    crc: TEST_P24_CRC,
  });
  return {
    orderId,
    sessionId,
    merchantId: 1,
    requestId,
    refundsUuid,
    amount,
    currency: "PLN",
    timestamp: 1_767_225_600,
    status,
    sign,
  };
}

export function postP24Refund(
  body: ReturnType<typeof refundNotification>,
): Promise<RouteResult> {
  return callRoute(refundPost as RouteHandler, {
    method: "POST",
    path: "/api/p24/refund",
    body,
  });
}
