import { vi } from "vitest";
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

/** Like postP24Status, plus the number of verifyTransaction calls made by this request. */
export async function postP24StatusWatchingVerify(
  body: P24Notification,
): Promise<{ result: RouteResult; verifyCalls: number }> {
  const p24 = await import("@/integrations/p24/client");
  const spy = vi.spyOn(p24, "verifyTransaction");
  try {
    const result = await postP24Status(body);
    return { result, verifyCalls: spy.mock.calls.length };
  } finally {
    spy.mockRestore();
  }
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
