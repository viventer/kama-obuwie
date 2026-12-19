import { randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { runReturnsJob } from "@/modules/returns/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { AppError, logError } from "@/server/errors";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";

/**
 * Parcel statuses of store returns and the cleaning after them. QStash schedule: `CRON_TZ=Europe/Warsaw 0 12,14,16 * * *`.
 * 500 makes QStash deliver again, and a failure goes to the list of background actions.
 */
async function handler(req: NextRequest) {
  const delivery = qstashDelivery(req);
  const task = AUTOMATIC_TASKS.returnsRefresh;
  try {
    await runReturnsJob(await requireUser());
    await reportTaskSuccess(task.key);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError("returns.job", error);
    // Only a message made for the user goes to the list.
    await reportTaskFailure(task.key, {
      title: task.title,
      reason:
        error instanceof AppError
          ? error.message
          : "Nie udało się odświeżyć statusów zwrotów.",
      runId: delivery.messageId ?? randomUUID(),
      attempts: delivery.attempt,
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("returns-refresh", handler);
