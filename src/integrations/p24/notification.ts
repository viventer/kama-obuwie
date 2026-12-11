import "server-only";

import {
  type TransactionNotificationData,
  TransactionNotificationDataSchema,
} from "./schemas";
import {
  computeP24Sign,
  p24NotificationSignParams,
  p24SignsEqual,
} from "./sign";

type ParsedNotification =
  | { ok: true; data: TransactionNotificationData }
  | { ok: false; reason: string; sessionId?: string };

/** Checks the shape and the signature of a payment notification. The reason names fields, never their values. */
export function parseP24Notification(
  text: string,
  crc: string,
): ParsedNotification {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, reason: "body is not valid JSON" };
  }

  const parsed = TransactionNotificationDataSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map(
      (issue) => issue.path.join(".") || "(root)",
    );
    return {
      ok: false,
      reason: `invalid fields: ${fields.join(", ")}`,
      sessionId: readSessionId(body),
    };
  }

  const { sign, ...signed } = parsed.data;
  const expected = computeP24Sign(p24NotificationSignParams(signed, crc));
  if (!p24SignsEqual(sign, expected)) {
    return {
      ok: false,
      reason: "bad signature",
      sessionId: signed.sessionId,
    };
  }
  return { ok: true, data: parsed.data };
}

function readSessionId(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || !("sessionId" in body)) return;
  return typeof body.sessionId === "string"
    ? body.sessionId.slice(0, 100)
    : undefined;
}
