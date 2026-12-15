import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { refreshPromotions } from "@/modules/promotions/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { AppError, logError } from "@/server/errors";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";

/** `runId`: the run that "Odśwież" started. The nightly schedule sends no body. */
const BodySchema = z.object({ runId: z.uuid().optional() });

/**
 * Reads the highlight data from Allegro: every night and after "Odśwież". 500 makes QStash deliver again, and a failure
 * goes to the list of background actions like the other automatic tasks.
 */
async function handler(req: NextRequest) {
  // One QStash message is one run: its retries keep the message id, so the repeat counter grows once per message.
  const delivery = qstashDelivery(req);
  const task = AUTOMATIC_TASKS.promotionsRefresh;
  try {
    const body = BodySchema.parse(await req.json().catch(() => ({})));
    const result = await refreshPromotions(await requireUser(), body.runId);
    // The first delivery that finds the lock taken is a duplicate or a second run: nothing to do. A retry that finds
    // it taken follows an attempt that died with the lock: fail, so QStash tries again after the lock has expired.
    if (result.skipped && delivery.attempt > 1) {
      throw new AppError(
        "CONFLICT",
        "Poprzednie odświeżanie nie zakończyło się. Zostanie ponowione.",
      );
    }
    if (!result.skipped && result.saved) await reportTaskSuccess(task.key);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("promotions.refresh", error);
    // Only a message made for the user goes to the list.
    await reportTaskFailure(task.key, {
      title: task.title,
      reason:
        error instanceof AppError
          ? error.message
          : "Nie udało się odświeżyć danych do wyróżnień.",
      runId: delivery.messageId ?? randomUUID(),
      attempts: delivery.attempt,
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("promotions-refresh", handler);
