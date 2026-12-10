import { POST as registerPost } from "@/app/api/p24/register/route";
import { POST as statusPost } from "@/app/api/p24/status/route";
import { computeP24Sign, p24NotificationSignParams } from "@/helpers/p24Sign";
import { vi } from "vitest";
import { callRoute, type RouteHandler, type RouteResult } from "../support/route";

export interface P24Notification {
  merchantId?: number;
  posId?: number;
  sessionId: string;
  amount: number;
  originAmount?: number;
  currency?: string;
  orderId: number;
  methodId?: number;
  statement?: string;
  sign: string;
}

/**
 * Suma kontrolna powiadomienia P24. W warstwie int zmienne P24_* są zakazane,
 * więc crc jest pusty, gdy proces go nie ma.
 */
export function notificationSign(input: Omit<P24Notification, "sign">): string {
  return computeP24Sign(
    p24NotificationSignParams(input, process.env.P24_CRC ?? ""),
  );
}

export function postP24Status(body: P24Notification): Promise<RouteResult> {
  return callRoute(statusPost as RouteHandler, {
    method: "POST",
    path: "/api/p24/status",
    body,
  });
}

/** Jak postP24Status, plus liczba wywołań verifyTransaction w tym żądaniu. */
export async function postP24StatusWatchingVerify(
  body: P24Notification,
): Promise<{ result: RouteResult; verifyCalls: number }> {
  const p24 = await import("@/server-actions/p24");
  const spy = vi.spyOn(p24, "verifyTransaction");
  try {
    const result = await postP24Status(body);
    return { result, verifyCalls: spy.mock.calls.length };
  } finally {
    spy.mockRestore();
  }
}

export function postP24Register(body: { orderId: string; channel?: number }): Promise<RouteResult> {
  return callRoute(registerPost as RouteHandler, {
    method: "POST",
    path: "/api/p24/register",
    body,
  });
}
