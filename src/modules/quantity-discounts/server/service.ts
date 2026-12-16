import "server-only";

import { randomUUID } from "node:crypto";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import type {
  SetAutomationInput,
  SetCategoryExcludedInput,
  SetPercentageInput,
  TakeOverInput,
} from "../schemas";
import { logFailure } from "./failures";
import { readState } from "./state";
import {
  claimLock,
  extendLock,
  isRunning,
  queueLock,
  releaseLock,
  saveCategoryExcluded,
  saveDiscounts,
  saveSettings,
} from "./store";

export { RunFailedError } from "./failures";
export { RunBusyError, runQuantityDiscounts } from "./run";

const runInProgress = () =>
  new AppError("CONFLICT", "Trwa uruchomienie. Poczekaj na koniec.");

/** The page locks the settings during a run (spec §4.5). A run that starts right after reads the new value. */
async function refuseDuringRun(): Promise<void> {
  if (await isRunning()) throw runInProgress();
}

export async function setAutomation(
  actor: Actor,
  { enabled }: SetAutomationInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await refuseDuringRun();
  await saveSettings(actor, { enabled });
}

export async function setPercentage(
  actor: Actor,
  { percentage }: SetPercentageInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await refuseDuringRun();
  await saveSettings(actor, { percentage });
}

export async function setCategoryExcluded(
  actor: Actor,
  { categoryId, excluded }: SetCategoryExcludedInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await refuseDuringRun();
  await saveCategoryExcluded(actor, categoryId, excluded);
}

/**
 * Makes the manual discounts of the categories managed. Changes nothing at Allegro. Reads the discounts again and
 * returns only the categories that could still be taken over. Holds the lock of a run: both write the same documents.
 */
export async function takeOver(
  actor: Actor,
  { categoryIds }: TakeOverInput,
): Promise<{ categoryIds: string[] }> {
  authorize(actor, "panel.access");
  const owner = randomUUID();
  if (!(await claimLock(owner))) throw runInProgress();
  try {
    const { plans, discounts, offers, categories } = await readState();
    const taken = plans.filter(
      (plan) => plan.canTakeOver && categoryIds.includes(plan.categoryId),
    );
    const categoryOf = new Map(offers.map((o) => [o.id, o.categoryId]));
    if (!(await extendLock(owner))) throw runInProgress();
    await Promise.all(
      taken.map(({ categoryId, owned, manual }) => {
        const promotionIds = [...owned, ...manual].map(({ id }) => id);
        const offerIds = discounts.flatMap((discount) =>
          promotionIds.includes(discount.id) ? discount.offerIds : [],
        );
        return saveDiscounts(categoryId, {
          promotionIds,
          takenOver: true,
          acceptedOfferIds: [...new Set(offerIds)].filter(
            (id) => categoryOf.get(id) === categoryId,
          ),
          skipped:
            categories.find((c) => c.categoryId === categoryId)?.skipped ?? [],
        });
      }),
    );
    return { categoryIds: taken.map(({ categoryId }) => categoryId) };
  } finally {
    await releaseLock(owner).catch((error) => logFailure("release", error));
  }
}

/** "Uruchom teraz" and "Ponów" in the background actions: takes the lock and sends the job to QStash. */
export async function startRun(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");
  const runId = randomUUID();
  if (!(await queueLock(runId))) throw runInProgress();
  try {
    await getQstashClient().publishJSON({
      url: `${getInternalBaseUrl()}/api/jobs/quantity-discounts`,
      body: { runId },
      retries: 3,
      timeout: "5m",
    });
  } catch (error) {
    logFailure("startRun", error);
    // Frees only the queued lock: a message that arrived after all keeps the one it took.
    await releaseLock(runId);
    throw new AppError("EXTERNAL", "Nie udało się uruchomić przebiegu.");
  }
}
