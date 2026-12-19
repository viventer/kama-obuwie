import { type NextRequest, NextResponse } from "next/server";
import { parseP24RefundNotification } from "@/integrations/p24/refund";
import { confirmRefund } from "@/modules/returns/server/service";
import { getP24Env } from "@/server/env";
import { logError } from "@/server/errors";

const status = (code: number) => new NextResponse(null, { status: code });

/**
 * P24 tells the result of a refund. 200 also for one we do not know, so P24 does not repeat it; 400 refuses the data and
 * 503 asks it to come back. A 400 is logged with its reason only: never the body or the signature.
 */
export async function POST(request: NextRequest) {
  try {
    const notification = parseP24RefundNotification(
      await request.text(),
      getP24Env().P24_CRC,
    );
    if (!notification.ok) {
      console.warn(`P24 refund: rejected with 400: ${notification.reason}`);
      return status(400);
    }
    if ((await confirmRefund(notification.data)) === "ignored") {
      console.warn("P24 refund: ignored, no return matches it");
    }
    return status(200);
  } catch (error) {
    logError("returns.confirmRefund", error);
    return status(503);
  }
}
