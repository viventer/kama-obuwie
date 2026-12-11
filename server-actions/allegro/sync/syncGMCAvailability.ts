"use server";

import { Client } from "@upstash/qstash";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { OfferWithId } from "@/firebase/schemas/offersSchemas";
import { getInternalBaseUrl } from "@/lib/internalBaseUrl";
import { syncMerchantCenterProductAvailability } from "@/server-actions/merchantCenter/manageProducts";
import {
  GMC_SYNC_KEY,
  getSyncJobState,
  patchSyncJobState,
  resetSyncJobState,
} from "@/upstash/syncJobState";
import { getCurrentUserId, verifyUser } from "../../auth/auth";

const qstashClient = new Client({
  token: process.env.QSTASH_TOKEN!,
});

export const triggerGMCSync = async () => {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const userId = await getCurrentUserId();
  if (!userId) {
    throw new Error("Nie można zidentyfikować użytkownika");
  }

  const current = await getSyncJobState(GMC_SYNC_KEY);
  if (current.status === "running") {
    throw new Error(
      "Synchronizacja jest już w toku. Poczekaj na zakończenie poprzedniej synchronizacji.",
    );
  }

  try {
    await resetSyncJobState(GMC_SYNC_KEY, {
      status: "queued",
      queued: new Date().toISOString(),
    });

    const baseUrl = getInternalBaseUrl();
    const url = `${
      baseUrl.startsWith("http") ? baseUrl : `https://${baseUrl}`
    }/api/sync/gmc/availability`;

    console.log(`🚀 Triggering background sync to: ${url}`);

    const result = await qstashClient.publishJSON({
      url,
      body: {
        triggeredAt: new Date().toISOString(),
        userId,
      },
      retries: 2,
    });

    console.log(`✅ Sync job queued with ID: ${result.messageId}`);

    await patchSyncJobState(GMC_SYNC_KEY, {
      jobId: result.messageId,
    });

    return {
      success: true,
      jobId: result.messageId,
      message: "Synchronizacja została uruchomiona w tle",
    };
  } catch (error) {
    console.error("❌ Failed to trigger sync:", error);

    await patchSyncJobState(GMC_SYNC_KEY, {
      status: "error",
      error: error instanceof Error ? error.message : "Unknown error",
    });

    throw new Error(
      `Nie udało się uruchomić synchronizacji: ${
        error instanceof Error ? error.message : "Nieznany błąd"
      }`,
    );
  }
};

export const syncGMCAvailability = async (batch: number) => {
  const BATCH_SIZE = 50;

  console.log(`🚀 Starting GMC availability synchronization batch ${batch}...`);

  const offers = await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref
      .where("isAddedToMerchantCenter", "==", true)
      .limit(BATCH_SIZE)
      .offset(batch * BATCH_SIZE),
  );

  const hasMore = offers?.length === BATCH_SIZE;

  console.log(
    `📦 Fetched ${offers?.length} offers for batch ${batch}. Has more: ${hasMore}`,
  );

  for (const offer of offers || []) {
    if (!offer.SKU) {
      console.warn(
        `⚠️ Offer ${offer.id} is missing SKU. Skipping availability sync.`,
      );
      continue;
    }

    try {
      await syncMerchantCenterProductAvailability(
        offer.SKU,
        offer.availability,
      );
    } catch (error) {
      console.error(
        `❌ Failed to sync availability for offer ${offer.id} (SKU: ${offer.SKU}):`,
        error,
      );
    }
  }

  const result = {
    success: true,
    batch,
    hasMore,
    processedOffers: offers?.length || 0,
    nextBatch: hasMore ? batch + 1 : null,
  };

  return result;
};
