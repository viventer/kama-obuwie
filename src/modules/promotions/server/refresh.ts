import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  type AllegroActiveOffer,
  type AllegroPromoOption,
  type CallCounter,
  fetchActiveOffers,
  fetchHighlightCharges,
  fetchOrderLines,
  fetchPromoOptions,
} from "@/integrations/allegro/promotions";
import {
  listCategories,
  listLegacyProducts,
  listProducts,
} from "@/modules/catalog/server/queries";
import { getOffers } from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { getInternalBaseUrl } from "@/server/jobs/internalBaseUrl";
import { getQstashClient } from "@/server/jobs/qstash";
import { redis } from "@/server/redis";
import { warsawDate } from "../rules/dates";
import {
  HIGHLIGHT_COST_GROSZE,
  type PromotionView,
  type RenewalWarning,
} from "../schemas";
import { assembleColours, type Linked, linkOffers } from "./colours";
import { isRunning, syncHistory } from "./history";
import { saveSnapshot } from "./snapshot";

const DAY_MS = 86_400_000;
/** Orders: 100 days, so the sales during a highlight that ended 90 days ago are counted whole. */
const ORDER_DAYS = 100;
/** Documents of the history older than this are not read. A highlight lasts 10 days. */
const HISTORY_DAYS = ORDER_DAYS + 10;
/** A run that takes longer than this loses the lock and must not save its data. */
const LOCK_SECONDS = 10 * 60;
const STATE_SECONDS = 7 * 24 * 60 * 60;
/** Above this part of the active shoe offers not found in our offers, the refresh reports it. */
const UNLINKED_REPORT_SHARE = 0.02;

// ---------- Redis ----------
//
// `promotions:refresh:lock`: `<runId>:queued` after "Odśwież" (the job waits in QStash), `<runId>:running` after the
//   job took it. Expires after 10 minutes, so a lost job frees it. Only the owner removes it.
// `promotions:refresh:state`: `{ status, at, reason? }`, what the page shows: `running`, or `failed` with the reason.
//   No key: the last refresh went well (or none yet).
const LOCK_KEY = "promotions:refresh:lock";
const STATE_KEY = "promotions:refresh:state";

const StateSchema = z.object({
  status: z.enum(["running", "failed"]),
  at: z.iso.datetime({ offset: true }),
  reason: z.string().optional(),
});
type State = z.infer<typeof StateSchema>;

/** Takes the lock for a run: free, or queued for this very run. A second delivery of the same message gets 0. */
const CLAIM_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if not current or current == ARGV[1] .. ":queued" then
  redis.call("SET", KEYS[1], ARGV[1] .. ":running", "EX", ARGV[2])
  return 1
end
return 0
`;

/** Removes the lock only when it belongs to this run. */
const RELEASE_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if current and string.sub(current, 1, string.len(ARGV[1]) + 1) == ARGV[1] .. ":" then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

const claimLock = async (runId: string): Promise<boolean> =>
  (await redis.eval(CLAIM_SCRIPT, [LOCK_KEY], [runId, LOCK_SECONDS])) === 1;

const releaseLock = async (runId: string): Promise<void> => {
  await redis.eval(RELEASE_SCRIPT, [LOCK_KEY], [runId]);
};

const ownsLock = async (runId: string): Promise<boolean> =>
  (await redis.get<string>(LOCK_KEY)) === `${runId}:running`;

const writeState = (state: State) =>
  redis.set(STATE_KEY, state, { ex: STATE_SECONDS });

/** The state of the last refresh for the page. */
export async function readRefreshState(): Promise<PromotionView["refresh"]> {
  const [lock, raw] = await Promise.all([
    redis.get<string>(LOCK_KEY),
    redis.get<unknown>(STATE_KEY),
  ]);
  const state = StateSchema.safeParse(raw);
  if (lock) {
    return {
      status: "running",
      startedAt:
        state.success && state.data.status === "running"
          ? state.data.at
          : new Date().toISOString(),
    };
  }
  if (!state.success) return { status: "idle" };
  return state.data.status === "failed"
    ? {
        status: "failed",
        failedAt: state.data.at,
        reason: state.data.reason ?? REFRESH_FAILED,
      }
    : // A job that died without a word: its lock has expired.
      { status: "failed", failedAt: state.data.at, reason: REFRESH_LOST };
}

const REFRESH_FAILED = "Nie udało się odświeżyć danych. Spróbuj ponownie.";
const REFRESH_LOST = "Odświeżanie nie zakończyło się. Spróbuj ponownie.";

/** A message for the page: ours and Allegro's are Polish and safe, anything else is not shown. */
function reasonOf(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof z.ZodError) {
    return "Allegro zwróciło dane w nieoczekiwanym formacie.";
  }
  return REFRESH_FAILED;
}

// ---------- Start ----------

/**
 * "Odśwież": takes the lock for a new run and sends the job to QStash with the run id. The job recognises the lock as
 * its own, so a message that QStash delivers twice starts one run. When the job cannot be sent, the lock is released.
 */
export async function startPromotionsRefresh(actor: Actor): Promise<void> {
  authorize(actor, "panel.access");

  const runId = randomUUID();
  const taken = await redis.set(LOCK_KEY, `${runId}:queued`, {
    nx: true,
    ex: LOCK_SECONDS,
  });
  if (!taken) {
    throw new AppError(
      "CONFLICT",
      "Dane są właśnie odświeżane. Poczekaj na koniec.",
    );
  }
  const previous = await redis.get<unknown>(STATE_KEY);
  try {
    await writeState({ status: "running", at: new Date().toISOString() });
    await getQstashClient().publishJSON({
      url: `${getInternalBaseUrl()}/api/jobs/promotions-refresh`,
      body: { runId },
      retries: 2,
      timeout: "9m",
    });
  } catch (error) {
    logError("promotions.startRefresh", error);
    await releaseLock(runId);
    if (previous === null) await redis.del(STATE_KEY);
    else await redis.set(STATE_KEY, previous, { ex: STATE_SECONDS });
    throw new AppError("EXTERNAL", "Nie udało się uruchomić odświeżania.");
  }
}

// ---------- The job ----------

/** Counts only: Allegro requests made, active offers, and those that match none of our colours. */
type RefreshSummary = {
  skipped: false;
  calls: number;
  colours: number;
  activeOffers: number;
  unlinkedOffers: number;
  /** More than 2% of the active shoe offers are unlinked: the connection of offers needs a look. */
  tooManyUnlinked: boolean;
  /** False: the data of this run was not saved, a newer run owns the page. */
  saved: boolean;
};

export type RefreshResult = { skipped: true } | RefreshSummary;

/**
 * The job of "Odśwież" (`runId` from the message) and of the night (no `runId`): reads everything from Allegro and
 * replaces the data only when it is complete. Any failure throws and leaves the previous data. A run that does not get
 * the lock (another one runs, or this message was delivered twice) returns `skipped`.
 */
export async function refreshPromotions(
  actor: Actor,
  messageRunId?: string,
): Promise<RefreshResult> {
  authorize(actor, "panel.access");

  const runId = messageRunId ?? randomUUID();
  if (!(await claimLock(runId))) return { skipped: true };

  try {
    await writeState({ status: "running", at: new Date().toISOString() });
    const summary = await runRefresh(actor, runId);
    if (summary.saved) await redis.del(STATE_KEY);
    return summary;
  } catch (error) {
    // A run that lost its lock leaves the state to the run that came after it.
    if (await ownsLock(runId)) {
      await writeState({
        status: "failed",
        at: new Date().toISOString(),
        reason: reasonOf(error),
      });
    }
    throw error;
  } finally {
    await releaseLock(runId);
  }
}

async function runRefresh(
  actor: Actor,
  runId: string,
): Promise<RefreshSummary> {
  // Before the first read: a highlight switched on while this runs is later than this moment, so it is not lost.
  const fetchedAt = new Date();
  const now = fetchedAt.getTime();
  const ordersFrom = new Date(now - ORDER_DAYS * DAY_MS);
  const counter: CallCounter = { calls: 0 };

  const [
    active,
    promo,
    orders,
    charges,
    offers,
    products,
    legacyProducts,
    categories,
  ] = await Promise.all([
    fetchActiveOffers(counter),
    fetchPromoOptions(counter),
    fetchOrderLines(counter, ordersFrom, fetchedAt),
    fetchHighlightCharges(counter, ordersFrom, fetchedAt),
    getOffers(actor),
    listProducts(actor),
    listLegacyProducts(actor),
    listCategories(actor),
  ]);

  const linked = linkOffers({
    offers,
    products,
    legacyProducts,
    categories,
    active,
  });
  const { periods, panelOfferIds } = await syncHistory({
    now,
    since: now - HISTORY_DAYS * DAY_MS,
    promo,
    charges,
    slots: linked.slots,
  });
  const colours = assembleColours({
    linked,
    fetchedAt,
    ordersFrom,
    promo,
    orders,
    periods,
  });

  const shoeOffers = active.length - linked.accessories;
  const tooManyUnlinked =
    shoeOffers > 0 &&
    linked.unlinked.length / shoeOffers > UNLINKED_REPORT_SHARE;
  const saved = await saveSnapshot(
    {
      fetchedAt,
      colours,
      renewals: renewalWarnings({ active, promo, linked, panelOfferIds, now }),
      billingAccess: charges !== null,
      activeOffers: active.length,
      unlinkedOffers: linked.unlinked.length,
    },
    () => ownsLock(runId),
  );

  const summary: RefreshSummary = {
    skipped: false,
    calls: counter.calls,
    colours: colours.length,
    activeOffers: active.length,
    unlinkedOffers: linked.unlinked.length,
    tooManyUnlinked,
    saved,
  };
  console.log(
    `[promotions.refresh] ${saved ? "saved" : "NOT saved (newer run or lost lock)"} calls=${counter.calls} colours=${colours.length} active=${active.length} unlinked=${linked.unlinked.length} accessories=${linked.accessories} elapsedMs=${Date.now() - now}`,
  );
  if (tooManyUnlinked) {
    console.warn(
      `[promotions.refresh] ${linked.unlinked.length} of ${shoeOffers} active offers match no colour (over ${UNLINKED_REPORT_SHARE * 100}%), e.g. ${linked.unlinked
        .slice(0, 5)
        .map((offer) => offer.id)
        .join(", ")}`,
    );
  }
  return summary;
}

/**
 * Every highlight that Allegro will charge for again, whoever switched it on: it renews, or another package waits for
 * the end of this one. An offer that is no longer active is included when it is one of the panel: its renewal is paid
 * too, and nobody sees the offer any more.
 */
function renewalWarnings(input: {
  active: AllegroActiveOffer[];
  promo: AllegroPromoOption[];
  linked: Linked;
  panelOfferIds: Set<string>;
  now: number;
}): RenewalWarning[] {
  const activeById = new Map(input.active.map((offer) => [offer.id, offer]));
  const drafts = new Map(input.linked.drafts.map((d) => [d.id, d]));
  const warnings: RenewalWarning[] = [];
  for (const option of input.promo) {
    const pkg = option.basePackage;
    const offer = activeById.get(option.offerId);
    const fromPanel = input.panelOfferIds.has(option.offerId);
    if (!pkg || !isRunning(option, input.now)) continue;
    if (!offer && !fromPanel) continue;
    const renews = pkg.validTo === null || pkg.nextCycleDate !== null;
    const pending = option.pendingBasePackageId;
    if (!renews && pending === null) continue;

    const slot = input.linked.slots.get(option.offerId);
    const draft = slot ? drafts.get(slot.colourId) : undefined;
    // The date of the next charge: the next cycle, or the end of this package when another one waits for it.
    const renewsOn = pkg.nextCycleDate ?? (pending ? pkg.validTo : null);
    const charged = renews ? pkg.id : pending;
    warnings.push({
      offerId: option.offerId,
      name:
        slot && draft
          ? `${draft.model}, ${draft.colour}, rozmiar ${slot.size}`
          : (offer?.name ?? `Oferta ${option.offerId}`),
      renewsOn: renewsOn ? warsawDate(new Date(renewsOn)) : null,
      costGrosze: charged === "emphasized10d" ? HIGHLIGHT_COST_GROSZE : null,
      source: fromPanel ? "panel" : "allegro",
    });
  }
  return warnings;
}
