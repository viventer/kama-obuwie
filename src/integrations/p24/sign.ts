import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Pure P24 signature: sha384 of a JSON string with a fixed key order.
 * Reads no environment variables; the caller passes the CRC and identifiers.
 */
export function computeP24Sign(params: object): string {
  return createHash("sha384").update(JSON.stringify(params)).digest("hex");
}

export type P24NotificationSignFields = {
  merchantId: number;
  posId: number;
  sessionId: string;
  amount: number;
  originAmount: number;
  currency: string;
  orderId: number;
  methodId: number;
  statement: string;
};

/**
 * Sign parameters of a P24 notification.
 * The key order is part of the signature:
 * merchantId, posId, sessionId, amount, originAmount, currency, orderId, methodId, statement, crc.
 */
export function p24NotificationSignParams(
  notification: P24NotificationSignFields,
  crc: string,
) {
  return {
    merchantId: notification.merchantId,
    posId: notification.posId,
    sessionId: notification.sessionId,
    amount: notification.amount,
    originAmount: notification.originAmount,
    currency: notification.currency,
    orderId: notification.orderId,
    methodId: notification.methodId,
    statement: notification.statement,
    crc,
  };
}

export function p24SignsEqual(received: string, expected: string): boolean {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  if (receivedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(receivedBytes, expectedBytes);
}
