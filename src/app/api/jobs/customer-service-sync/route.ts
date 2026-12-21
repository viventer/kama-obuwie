import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { syncCustomerService } from "@/modules/customer-service/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { AppError, logError } from "@/server/errors";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";

/**
 * Reads messages, discussions and claims from Allegro every 15 minutes (F10). 500 makes QStash deliver again, and a
 * failure goes to the list of background actions like the other automatic tasks.
 */
async function handler(req: NextRequest) {
  // One QStash message is one run: its retries keep the message id, so the repeat counter grows once per message.
  const delivery = qstashDelivery(req);
  const task = AUTOMATIC_TASKS.customerService;
  try {
    const result = await syncCustomerService(await requireUser());
    if (!result.skipped) await reportTaskSuccess(task.key);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("customerService.sync", error);
    // Only a message made for the user goes to the list.
    await reportTaskFailure(task.key, {
      title: task.title,
      reason:
        error instanceof AppError
          ? error.message
          : "Nie udało się pobrać wiadomości z Allegro.",
      runId: delivery.messageId ?? randomUUID(),
      attempts: delivery.attempt,
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("customer-service-sync", handler);
