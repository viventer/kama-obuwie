import "server-only";

import { randomUUID } from "node:crypto";
import { AllegroError } from "@/integrations/allegro/client";
import {
  isRefusal,
  isServiceFailure,
} from "@/integrations/allegro/quantity-discounts";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { CategoryPlan } from "../plan";
import type { LastRun, QuantityDiscountCategory } from "../schemas";
import {
  type CategoryFailure,
  describeFailures,
  LockLostError,
  logFailure,
  RunFailedError,
  reasonOf,
} from "./failures";
import { applyPlan, UnknownDeleteError } from "./rebuild";
import { readState } from "./state";
import {
  claimLock,
  extendLock,
  isRunning,
  readCategories,
  readSettings,
  releaseLock,
  saveDiscounts,
  saveLastRun,
} from "./store";

/** After this time no next category starts: QStash gives up after 5 minutes. The next delivery does the rest. */
const MAX_RUN_MS = 4 * 60_000;

/** Another run holds the lock. The route answers 500 without a report, so QStash delivers the message again. */
export class RunBusyError extends Error {
  constructor() {
    super("Another run of quantity discounts holds the lock");
    this.name = "RunBusyError";
  }
}

/** `skipped`: the night of a switched off automation. */
export type RunResult =
  | { skipped: true }
  | { skipped: false; lastRun: LastRun };

type Outcome = {
  lastRun: LastRun;
  failures: CategoryFailure[];
  /** Categories the run did not get to, known to have no discount. They are reported, but not counted as failed. */
  waiting: CategoryFailure[];
};

/**
 * Brings the discounts at Allegro to the planned state (spec §4). Throws `RunBusyError`, or after `lastRun` is saved an
 * `RunFailedError` when a category failed.
 */
export async function runQuantityDiscounts(
  actor: Actor,
  run: { runId?: string; trigger: "night" | "panel" },
): Promise<RunResult> {
  authorize(actor, "panel.access");
  const owner = randomUUID();
  if (!(await claimLock(owner, run.runId))) throw new RunBusyError();

  let outcome: Outcome;
  try {
    if (run.trigger === "night" && !(await readSettings()).enabled)
      return { skipped: true };
    outcome = await carryOut(owner);
  } finally {
    // Only now may the page read the result: `lastRun` is saved. A lock that stays expires in 2 minutes.
    await releaseLock(owner).catch((error) => logFailure("release", error));
  }
  const { failures, waiting, lastRun } = outcome;
  if (failures.length > 0 || lastRun.error)
    throw new RunFailedError(
      await describeFailures([...failures, ...waiting], lastRun.error),
      lastRun.error !== null || failures.some(({ settled }) => !settled),
    );
  return { skipped: false, lastRun };
}

async function carryOut(owner: string): Promise<Outcome> {
  const startedAt = Date.now();
  const counts = { created: 0, rebuilt: 0, removed: 0, unchanged: 0 };
  const failures: CategoryFailure[] = [];
  let waiting: CategoryFailure[] = [];
  let stopped: string | null = null;
  let lost = false;
  const keepLock = async () => {
    if (!(await extendLock(owner))) throw new LockLostError();
  };

  const state = await readState().catch((error) => {
    stopped = `${reasonOf(error, "Nie udało się odczytać ofert i rabatów")}.`;
    return null;
  });
  /** Offer → the category of this run that was to give it back, but still has it in its discount. */
  const kept = new Map<string, string>();
  /** Allegro takes no new discounts now: another rebuild would only lose a good one. */
  let noRebuilds = false;
  const plans = state?.plans ?? [];
  if (!state) waiting = await knownWithoutDiscount();
  for (const [index, plan] of plans.entries()) {
    const { categoryId, action } = plan;
    const changes = action.type !== "none" && action.type !== "error";
    if (changes && Date.now() - startedAt >= MAX_RUN_MS) {
      stopped =
        "Przebieg trwał ponad 4 minuty, a pozostałe kategorie czekają na następny.";
      waiting = plans
        .slice(index)
        .filter((rest) => rest.action.type === "create")
        .map((rest) => withoutDiscount(rest.categoryId, "czeka na przebieg"));
      break;
    }
    const before = plan.owned.map(({ id }) => id);
    const held = new Set(before);
    try {
      if (action.type === "rebuild" && noRebuilds) {
        stopped =
          "Allegro nie przyjmuje nowych rabatów, więc pozostałe przebudowy czekają na następny przebieg.";
      } else {
        const document = await saveRecognised({
          plan,
          discounts: state?.discounts ?? [],
          document: state?.categories.find(
            (category) => category.categoryId === categoryId,
          ),
          keepLock,
        });
        if (action.type === "error")
          throw new AppError("INVALID", "ponad 1000 aktywnych ofert");
        if (action.type !== "remove" && changes) refuseKeptOffers(plan, kept);
        const done = await applyPlan({
          plan,
          offers: state?.offers ?? [],
          document,
          held,
          keepLock,
        });
        counts[done] += 1;
      }
    } catch (error) {
      logFailure("category", error, categoryId);
      const lostDiscount =
        action.type !== "remove" &&
        (held.size === 0 || error instanceof UnknownDeleteError);
      failures.push({
        categoryId,
        reason: reasonOf(error, "nieoczekiwany błąd"),
        withoutDiscount: lostDiscount,
        settled:
          !lostDiscount &&
          !before.some((id) => held.has(id)) &&
          isFinalRefusal(error),
      });
      if (lostDiscount && isServiceFailure(error)) noRebuilds = true;
      if (error instanceof LockLostError) {
        lost = true;
        break;
      }
    }
    for (const { id, offerIds } of state?.discounts ?? [])
      if (held.has(id))
        for (const offerId of offerIds) kept.set(offerId, categoryId);
  }

  if (lost || !(await extendLock(owner))) {
    // `lastRun` belongs to the run that took the lock, and so does the report. With no such run this one reports.
    if (await isRunning()) throw new RunBusyError();
    throw new AppError(
      "EXTERNAL",
      await describeFailures(failures, "Przebieg trwał za długo."),
    );
  }

  const lastRun: LastRun = {
    at: new Date().toISOString(),
    ...counts,
    failed: failures.length,
    error: stopped,
  };
  console.log(
    `[quantityDiscounts.run] created=${counts.created} rebuilt=${counts.rebuilt} removed=${counts.removed} unchanged=${counts.unchanged} failed=${failures.length} stopped=${stopped !== null} elapsedMs=${Date.now() - startedAt}`,
  );
  try {
    await saveLastRun(lastRun);
  } catch (error) {
    // The failed categories matter more than the summary: they still go to the report.
    if (failures.length === 0) throw error;
    logFailure("saveLastRun", error);
  }
  return { lastRun, failures, waiting };
}

const withoutDiscount = (
  categoryId: string,
  reason: string,
): CategoryFailure => ({ categoryId, reason, withoutDiscount: true });

/** Allegro does not want this list. An offer that has just ended or was taken is different at the next delivery. */
const isFinalRefusal = (error: unknown): boolean =>
  error instanceof AllegroError &&
  !isServiceFailure(error) &&
  !isRefusal(error, "inactiveOffer") &&
  !isRefusal(error, "offerTaken");

/**
 * Without the lists of Allegro: the categories that a previous delivery left in the middle of a change. The entry in
 * the background actions has one reason, and a later failure must not hide them.
 */
async function knownWithoutDiscount(): Promise<CategoryFailure[]> {
  const categories = await readCategories().catch(() => []);
  return categories
    .filter(
      ({ pending, promotionIds }) =>
        pending !== null || promotionIds.length === 0,
    )
    .map(({ categoryId }) =>
      withoutDiscount(categoryId, "nieudany poprzedni przebieg"),
    );
}

/**
 * A discount recognised by the intent of an interrupted run gets its place in the document, whatever the plan does with
 * the category: the next intent or a longer break must not make it a manual one.
 */
async function saveRecognised(input: {
  plan: CategoryPlan;
  discounts: { id: string; offerIds: string[] }[];
  document: QuantityDiscountCategory | undefined;
  keepLock: () => Promise<void>;
}): Promise<QuantityDiscountCategory | undefined> {
  const { plan, document } = input;
  const recognised = plan.owned
    .map(({ id }) => id)
    .filter((id) => !document?.promotionIds.includes(id));
  if (!document || recognised.length === 0) return document;

  const acceptedOfferIds = [
    ...new Set(
      input.discounts.flatMap(({ id, offerIds }) =>
        recognised.includes(id) ? offerIds : [],
      ),
    ),
  ];
  const saved = {
    promotionIds: plan.owned.map(({ id }) => id),
    takenOver: false,
    acceptedOfferIds,
    skipped: document.skipped.filter(
      ({ offerId }) => !acceptedOfferIds.includes(offerId),
    ),
  };
  await input.keepLock();
  await saveDiscounts(plan.categoryId, saved);
  return { ...document, ...saved, pending: null };
}

/**
 * Allegro would refuse the list after the old discount is gone, so the category stays as it is. Only categories that
 * this run has already been through count: two that swap their offers would wait for each other for ever.
 */
function refuseKeptOffers(
  plan: CategoryPlan,
  kept: ReadonlyMap<string, string>,
): void {
  const blocked = new Set(plan.blocked.map(({ offerId }) => offerId));
  if (plan.activeOfferIds.some((id) => kept.has(id) && !blocked.has(id)))
    throw new AppError(
      "CONFLICT",
      "oferta jest jeszcze w rabacie poprzedniej kategorii",
    );
}
