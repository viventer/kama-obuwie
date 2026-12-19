import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  RunBusyError,
  runBundleAutomation,
} from "@/modules/bundles/server/service";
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

/** The message comes once and then 3 more times. */
const LAST_DELIVERY = 4;

/** The same message gives the same run, so its next delivery goes on with it. */
function nightRunId(messageId: string | null): string {
  if (!messageId) return randomUUID();
  const hash = createHash("sha256")
    .update(`bundles:${messageId}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/** A failure answers 500, so QStash delivers again and the next delivery goes on from what is saved. */
async function handler(req: NextRequest) {
  const delivery = qstashDelivery(req);
  const task = AUTOMATIC_TASKS.bundles;
  try {
    const body = BodySchema.parse(await req.json().catch(() => ({})));
    const result = await runBundleAutomation(await requireUser(), {
      runId: body.runId ?? nightRunId(delivery.messageId),
      trigger: body.runId ? "panel" : "night",
    });
    if (!result.skipped) await reportTaskSuccess(task.key);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logError("bundles.automation", error);
    const busy = error instanceof RunBusyError;
    // Other work is no failure until QStash stops trying.
    if (!busy || delivery.attempt >= LAST_DELIVERY)
      await reportTaskFailure(task.key, {
        title: task.title,
        // Only a message made for the user goes to the list.
        reason: busy
          ? "Automat nie ruszył, bo trwała inna praca na zestawach."
          : error instanceof AppError
            ? error.message
            : "Nie udało się uruchomić automatu zestawów.",
        runId: delivery.messageId ?? randomUUID(),
        attempts: delivery.attempt,
      });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = qstashPostHandler("bundles", handler);
