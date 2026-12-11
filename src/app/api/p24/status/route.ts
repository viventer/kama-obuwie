import { type NextRequest, NextResponse } from "next/server";
import { parseP24Notification } from "@/integrations/p24/notification";
import { confirmPayment } from "@/modules/checkout/server/service";
import { getP24Env } from "@/server/env";
import { logError } from "@/server/errors";

const status = (code: number) => new NextResponse(null, { status: code });

/** A 400 is logged with its reason only: never the body, the signature or customer data. */
function reject(reason: string, sessionId?: string): NextResponse {
  console.warn(
    `P24 status: rejected with 400: ${reason}${sessionId ? ` (session ${sessionId})` : ""}`,
  );
  return status(400);
}

/** P24 repeats the notification until it gets a 200. A 503 asks it to come back, a 400 refuses the data. */
export async function POST(request: NextRequest) {
  try {
    const notification = parseP24Notification(
      await request.text(),
      getP24Env().P24_CRC,
    );
    if (!notification.ok) {
      return reject(notification.reason, notification.sessionId);
    }

    const result = await confirmPayment(notification.data);
    if (result.status === "rejected") {
      return reject(result.reason, notification.data.sessionId);
    }
    return status(result.status === "done" ? 200 : 503);
  } catch (error) {
    logError("checkout.confirmPayment", error);
    return status(503);
  }
}
