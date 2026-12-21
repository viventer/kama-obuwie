import { NextResponse } from "next/server";
import { syncCustomerService } from "@/modules/customer-service/server/service";
import { requireUser } from "@/server/auth/guards";
import { logError } from "@/server/errors";
import { qstashPostHandler } from "@/server/jobs/qstashRoute";

/**
 * Reads messages, discussions and claims from Allegro every 15 minutes (F10). 500 makes QStash deliver again. No schedule
 * calls it yet, and S1 adds the report to the list of background actions (`AUTOMATIC_TASKS`).
 */
async function handler() {
  try {
    const result = await syncCustomerService(await requireUser());
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("customerService.sync", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("customer-service-sync", handler);
