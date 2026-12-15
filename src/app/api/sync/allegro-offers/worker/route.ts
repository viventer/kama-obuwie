import { NextRequest, NextResponse } from "next/server";
import { syncAllegroOffers } from "@/modules/offers/server/service";
import { requireUser } from "@/server/auth/guards";
import {
  AUTOMATIC_TASKS,
  reportTaskFailure,
  reportTaskSuccess,
} from "@/server/background-actions/system-tasks";
import { logError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import { qstashDelivery, qstashPostHandler } from "@/server/jobs/qstashRoute";
import {
  ALLEGRO_SYNC_KEY,
  getSyncJobState,
  isAllegroBatchAlreadyProcessed,
  patchSyncJobState,
  type SyncJobState,
} from "@/server/jobs/syncJobState";

// One run is one job: the id the queue route saved, and before it is saved the time the job was queued.
const runIdOf = (state: SyncJobState) =>
  state.jobId ?? state.queued ?? state.started ?? "unknown";

// Reading the run id can fail too, and a failed report must never change the result of the sync.
async function reportFailure(req: NextRequest, reason: string) {
  try {
    await reportTaskFailure(AUTOMATIC_TASKS.allegroOffers.key, {
      title: AUTOMATIC_TASKS.allegroOffers.title,
      reason,
      runId: runIdOf(await getSyncJobState(ALLEGRO_SYNC_KEY)),
      attempts: qstashDelivery(req).attempt,
    });
  } catch (error) {
    logError("backgroundActions.reportTaskFailure", error);
  }
}

async function handler(req: NextRequest) {
  const body = await req.json();
  const batch = body.batch ?? 0;
  const channel = body.channel ?? "AL1";

  console.log(`[SYNC] allegro-offers worker channel=${channel} batch=${batch}`);

  // Wiadomość w locie z czasów AL2 (lub nieznany kanał): odrzucamy czysto,
  // bez kolejkowania kolejnych paczek (brak retry/pętli).
  if (channel !== "AL1") {
    console.warn(`[SYNC] ignoring message for removed channel ${channel}`);
    // Zamykamy tylko job running ze stanem zapisanym przez stary kod (kolejka
    // lub ostatnia paczka AL2). Job queued i running AL1-only zostają nietknięte.
    const current = await getSyncJobState(ALLEGRO_SYNC_KEY);
    if (
      current.status === "running" &&
      (current.nextChannel === "AL2" || current.lastChannel === "AL2")
    ) {
      await patchSyncJobState(ALLEGRO_SYNC_KEY, {
        status: "completed",
        completed: new Date().toISOString(),
      });
    }
    return NextResponse.json({
      success: true,
      skipped: true,
      ignored: true,
      channel,
      batch,
    });
  }

  const state = await getSyncJobState(ALLEGRO_SYNC_KEY);
  if (isAllegroBatchAlreadyProcessed({ channel, batch }, state)) {
    console.log(`[SYNC] skipping already processed ${channel} batch ${batch}`);
    return NextResponse.json({
      success: true,
      skipped: true,
      channel,
      batch,
    });
  }

  if (batch === 0 && channel === "AL1") {
    await patchSyncJobState(ALLEGRO_SYNC_KEY, {
      status: "running",
      started: new Date().toISOString(),
      error: "",
    });
  }

  try {
    const result = await syncAllegroOffers(await requireUser(), channel, batch);

    await patchSyncJobState(ALLEGRO_SYNC_KEY, {
      lastChannel: channel,
      lastBatch: String(batch),
      nextChannel: channel,
      nextBatch:
        result.nextBatch !== null && result.nextBatch !== undefined
          ? String(result.nextBatch)
          : "",
    });

    if (result.hasMore) {
      console.log(`🔗 Queueing next batch: ${result.nextBatch} for ${channel}`);

      const workerUrl = `${getInternalBaseUrl()}/api/sync/allegro-offers/worker`;
      await getQstashClient().publishJSON({
        url: workerUrl,
        body: {
          batch: result.nextBatch,
          channel,
        },
        retries: 2,
        timeout: "14m",
      });
    } else {
      const hasAnySuccess = result.AL1?.success;
      await patchSyncJobState(ALLEGRO_SYNC_KEY, {
        status: hasAnySuccess ? "completed" : "error",
        completed: new Date().toISOString(),
        results: JSON.stringify(result),
      });
      if (hasAnySuccess) {
        await reportTaskSuccess(AUTOMATIC_TASKS.allegroOffers.key);
      } else {
        await reportFailure(
          req,
          "Synchronizacja nie zakończyła się powodzeniem",
        );
      }
      console.log("✅ QStash worker: All batches completed!");
    }

    return NextResponse.json({
      success: true,
      message: result.hasMore
        ? `Batch ${batch} completed, next batch queued`
        : "All batches completed",
      result,
    });
  } catch (error) {
    console.error(
      "❌ QStash worker: Background Allegro sync job failed:",
      error,
    );

    await patchSyncJobState(ALLEGRO_SYNC_KEY, {
      status: "error",
      error: error instanceof Error ? error.message : "Unknown error",
    });
    await reportFailure(
      req,
      error instanceof Error ? error.message : "Nieznany błąd synchronizacji",
    );

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}

export const POST = qstashPostHandler("allegro-offers-worker", handler);
