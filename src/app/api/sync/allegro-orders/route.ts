import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { syncAllegroOrders } from "@/modules/orders/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";

async function handler(req: NextRequest) {
  // One QStash message is one run: its retries keep the message id, so the repeat counter grows once per message.
  const delivery = qstashDelivery(req);
  try {
    console.log(
      "[CRON] Rozpoczynam automatyczną synchronizację zamówień z Allegro...",
    );

    await syncAllegroOrders(await requireUser());

    console.log(
      "[CRON] Zakończono automatyczną synchronizację zamówień z Allegro",
    );
    await reportTaskSuccess(AUTOMATIC_TASKS.allegroOrders.key);

    return NextResponse.json({
      success: true,
      message: "Zamówienia zsynchronizowane",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[CRON] Błąd podczas automatycznej synchronizacji zamówień:",
      error,
    );
    await reportTaskFailure(AUTOMATIC_TASKS.allegroOrders.key, {
      title: AUTOMATIC_TASKS.allegroOrders.title,
      reason:
        error instanceof Error ? error.message : "Nieznany błąd synchronizacji",
      runId: delivery.messageId ?? randomUUID(),
      attempts: delivery.attempt,
    });

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Nieznany błąd synchronizacji",
        timestamp: new Date().toISOString(),
      },
      { status: 500 },
    );
  }
}

export const POST = qstashPostHandler("allegro-orders-cron", handler);
