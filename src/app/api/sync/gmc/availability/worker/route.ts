import { NextRequest, NextResponse } from "next/server";
import { syncGmcBatch } from "@/modules/offers/server/service";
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
  GMC_SYNC_KEY,
  getSyncJobState,
  isGmcBatchAlreadyProcessed,
  patchSyncJobState,
  type SyncJobState,
} from "@/server/jobs/syncJobState";

// One run is one job: the id the queue route saved, and before it is saved the time the job was queued.
const runIdOf = (state: SyncJobState) =>
  state.jobId ?? state.queued ?? state.started ?? "unknown";

// Reading the run id can fail too, and a failed report must never change the result of the sync.
async function reportFailure(req: NextRequest, reason: string) {
  try {
    await reportTaskFailure(AUTOMATIC_TASKS.gmcAvailability.key, {
      title: AUTOMATIC_TASKS.gmcAvailability.title,
      reason,
      runId: runIdOf(await getSyncJobState(GMC_SYNC_KEY)),
      attempts: qstashDelivery(req).attempt,
    });
  } catch (error) {
    logError("backgroundActions.reportTaskFailure", error);
  }
}

async function handler(req: NextRequest) {
  const body = await req.json();
  const batch = body.batch ?? 0;

  console.log(`[SYNC] gmc/availability worker batch=${batch}`);

  const state = await getSyncJobState(GMC_SYNC_KEY);
  if (isGmcBatchAlreadyProcessed(batch, state)) {
    console.log(`[SYNC] skipping already processed GMC batch ${batch}`);
    return NextResponse.json({
      success: true,
      skipped: true,
      batch,
    });
  }

  if (batch === 0) {
    await patchSyncJobState(GMC_SYNC_KEY, {
      status: "running",
      started: new Date().toISOString(),
      error: "",
    });
  }

  try {
    const result = await syncGmcBatch(await requireUser(), batch);

    await patchSyncJobState(GMC_SYNC_KEY, {
      lastBatch: String(batch),
      nextBatch:
        result.nextBatch !== null && result.nextBatch !== undefined
          ? String(result.nextBatch)
          : "",
    });

    if (result.hasMore) {
      console.log(`🔗 Queueing next batch: ${result.nextBatch}`);

      const workerUrl = `${getInternalBaseUrl()}/api/sync/gmc/availability/worker`;
      await getQstashClient().publishJSON({
        url: workerUrl,
        body: { batch: result.nextBatch },
        retries: 2,
        timeout: "14m",
      });
    } else {
      await patchSyncJobState(GMC_SYNC_KEY, {
        status: result.success ? "completed" : "error",
        completed: new Date().toISOString(),
        results: JSON.stringify(result),
      });
      if (result.success) {
        await reportTaskSuccess(AUTOMATIC_TASKS.gmcAvailability.key);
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
    console.error("❌ QStash worker: Background GMC sync job failed:", error);

    await patchSyncJobState(GMC_SYNC_KEY, {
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

export const POST = qstashPostHandler("gmc-availability-worker", handler);
