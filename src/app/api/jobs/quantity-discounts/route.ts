import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  RunBusyError,
  RunFailedError,
  runQuantityDiscounts,
} from "@/modules/quantity-discounts/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { AppError, logError } from "@/server/errors";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";

/** `runId`: the run that "Uruchom teraz" started. The nightly schedule sends no body. */
const BodySchema = z.object({ runId: z.uuid().optional() });

/**
 * A failure answers 500, so QStash delivers again and the next delivery finishes what is left. The exception is a list
 * that Allegro refused for good while the old discount is back: it waits for the next night.
 */
async function handler(req: NextRequest) {
  // One QStash message is one run: its retries keep the message id, so the repeat counter grows once per message.
  const delivery = qstashDelivery(req);
  const task = AUTOMATIC_TASKS.quantityDiscounts;
  try {
    const { runId } = BodySchema.parse(await req.json().catch(() => ({})));
    const result = await runQuantityDiscounts(await requireUser(), {
      runId,
      trigger: runId ? "panel" : "night",
    });
    if (!result.skipped) await reportTaskSuccess(task.key);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("quantityDiscounts.run", error);
    // A taken lock is no failure, but it needs another delivery: the run that holds it may be dead, and a category
    // would stay without its discount.
    if (!(error instanceof RunBusyError)) {
      await reportTaskFailure(task.key, {
        title: task.title,
        // Only a message made for the user goes to the list.
        reason:
          error instanceof AppError
            ? error.message
            : "Nie udało się uruchomić przebiegu.",
        runId: delivery.messageId ?? randomUUID(),
        attempts: delivery.attempt,
      });
    }
    const retry = !(error instanceof RunFailedError) || error.retry;
    return NextResponse.json({ ok: false }, { status: retry ? 500 : 200 });
  }
}

export const POST = qstashPostHandler("quantity-discounts", handler);
