import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Czysty podpis P24: sha384 z JSON-a o ustalonej kolejności kluczy.
 * Nie czyta zmiennych środowiskowych — crc i identyfikatory przekazuje wołający.
 */
export function computeP24Sign(params: object): string {
  return createHash("sha384").update(JSON.stringify(params)).digest("hex");
}

export type P24NotificationSignFields = {
  merchantId?: number;
  posId?: number;
  sessionId: string;
  amount: number;
  originAmount?: number;
  currency?: string;
  orderId: number;
  methodId?: number;
  statement?: string;
};

/**
 * Parametry sumy kontrolnej powiadomienia P24.
 * Kolejność kluczy jest częścią podpisu:
 * merchantId, posId, sessionId, amount, originAmount, currency, orderId, methodId, statement, crc.
 */
export function p24NotificationSignParams(
  notification: P24NotificationSignFields,
  crc: string,
) {
  return {
    merchantId: notification.merchantId ?? 0,
    posId: notification.posId ?? 0,
    sessionId: notification.sessionId,
    amount: notification.amount,
    originAmount: notification.originAmount ?? notification.amount,
    currency: notification.currency ?? "PLN",
    orderId: notification.orderId,
    methodId: notification.methodId ?? 1,
    statement: notification.statement ?? "",
    crc,
  };
}

export function p24SignsEqual(received: string, expected: string): boolean {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  if (receivedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(receivedBytes, expectedBytes);
}
