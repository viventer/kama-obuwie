import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import {
  ALLEGRO_SYNC_KEY,
  getSyncJobState,
  patchSyncJobState,
  resetSyncJobState,
} from "@/server/jobs/syncJobState";

/** Queues the first batch of the offer sync. The worker queues the next ones itself. */
export async function startAllegroSync(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");

  const { status } = await getSyncJobState(ALLEGRO_SYNC_KEY);
  if (status === "running") {
    throw new AppError(
      "CONFLICT",
      "Synchronizacja jest już w toku. Poczekaj na zakończenie poprzedniej synchronizacji.",
    );
  }

  await resetSyncJobState(ALLEGRO_SYNC_KEY, {
    status: "queued",
    queued: new Date().toISOString(),
  });
  try {
    const { messageId } = await getQstashClient().publishJSON({
      url: `${getInternalBaseUrl()}/api/sync/allegro-offers/worker`,
      body: { batch: 0, channel: "AL1" },
      retries: 2,
      timeout: "14m",
    });
    await patchSyncJobState(ALLEGRO_SYNC_KEY, { jobId: messageId });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Nieznany błąd";
    await patchSyncJobState(ALLEGRO_SYNC_KEY, {
      status: "error",
      error: reason,
    });
    throw new AppError(
      "EXTERNAL",
      `Nie udało się uruchomić synchronizacji: ${reason}`,
    );
  }
}
