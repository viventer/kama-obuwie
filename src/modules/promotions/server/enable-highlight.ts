import "server-only";

import { setTimeout as delay } from "node:timers/promises";

import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { AllegroError } from "@/integrations/allegro/client";
import {
  allegroOfferUrl,
  endsWithoutRenewal,
  getActiveOfferIds,
  getPromoOptions,
  HIGHLIGHT_PACKAGE_ID,
  hasTokenInMemory,
  type PromoOptions,
  switchHighlightOn,
  switchRenewalOff,
} from "@/integrations/allegro/promo-options";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import {
  CLAIM_MS,
  PERFORM_LIMIT_MS,
} from "@/server/background-actions/service";
import type {
  ActionItem,
  BackgroundOperation,
  OperationContext,
  PerformResult,
  Person,
} from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { warsawDate } from "../rules/dates";
import {
  ALREADY_HIGHLIGHTED_RESULT,
  HIGHLIGHT_COST_GROSZE,
  HIGHLIGHT_DAYS,
  HIGHLIGHT_OPERATION_TYPE,
  type HighlightSettings,
  HighlightSettingsSchema,
  PROMOTION_HIGHLIGHTS_COLLECTION,
  type PromotionHighlight,
} from "../schemas";

/*
 * Why the paid request is sent the way it is.
 *
 * The engine gives up on an attempt after 4 minutes and lets the next one start. A paid request that leaves after that
 * could follow a `verify` that said "not done", and the offer would be paid for twice. The HTTP timeout starts only
 * after it has a token, while a token refresh has no limit on purpose (auth.ts). Therefore, in this order:
 *
 * 1. the token is fetched first, in a race with the signal. A lost race sends nothing,
 * 2. every wait before the paid request is in such a race, the last one is the save of the intent,
 * 3. then `refuseLateRequest` checks, without any `await` before the request: the signal, the time left of the claim and
 *    that the token in memory is good for longer than the refresh buffer and the request. `allegroRequest` reads the
 *    token from memory synchronously, so the request leaves at once and ends within `CHANGE_MS`.
 *
 * Any check that fails is a `RetryableError`: the paid request surely did not leave.
 *
 * Reserve 20 s for CHANGE, 90 s for activation, 10 s for a fresh read, up to 60 s for renewal and its
 * verification, 10 s for history and 10 s of margin. Slow preparation can be retried before paying.
 *
 * A process that was frozen and wakes up late must not touch the document of a newer attempt either, so the intent and
 * "off" are saved only over the version of the document this attempt has seen.
 */
const TOKEN_MS = 30_000;
const CHANGE_MS = 20_000;
/** For every other request and every write. Enforced by `within`, because a request may first wait for a token. */
const STEP_MS = 10_000;
const READ_MS = 15_000;
const RENEWAL_ATTEMPTS = 5;
const ACTIVATION_MS = 90_000;
const RENEWAL_MS = 60_000;
const AFTER_INTENT_MS = 200_000;

const HIGHLIGHT_MS = HIGHLIGHT_DAYS * 24 * 60 * 60_000;

const NO_ANSWER = "Allegro nie odpowiedziało";
const RETRY_RENEWAL = "Ponów wyłączenie odnowienia";

type Context = OperationContext<HighlightSettings>;
type HighlightRef = FirebaseFirestore.DocumentReference;
/** The time of the last write of a document, to write only over the version that was read. */
type Version = FirebaseFirestore.Timestamp;
type OwnHighlight = { data: PromotionHighlight; version: Version };

/** Switches on one highlight and its end after 10 days. The only code that spends money on highlights. */
export const highlightOperation: BackgroundOperation<
  typeof HighlightSettingsSchema
> = {
  type: HIGHLIGHT_OPERATION_TYPE,
  label: "Wyróżnienia",
  itemNoun: ["oferta", "oferty", "ofert"],
  settings: HighlightSettingsSchema,
  parallelism: 3,
  repeatRisk: {
    text: "Jeśli wyróżnienie już trwa, nie włączaj go drugi raz: Allegro może naliczyć drugą opłatę.",
    serviceLabel: "Otwórz ofertę na Allegro",
    serviceHref: (item) => allegroOfferUrl(item.key),
    serviceIn: "na Allegro",
    serviceFrom: "z Allegro",
  },

  async perform(item, context) {
    const { signal } = context;
    const offerId = item.key;
    const ref = highlightRef(context.actionId, offerId);
    // Not a RetryableError: without the document nobody knows what an earlier attempt did.
    const own = await within(() => readHighlight(ref), signal, STEP_MS);
    const mayBeOn = own !== null && own.data.state !== "off";
    let version = own?.version ?? null;

    let options: PromoOptions;
    let active: boolean;
    try {
      await within(() => getAllegroUserAccessToken(), signal, TOKEN_MS);
      const [read, activeIds] = await within(
        () =>
          Promise.all([
            getPromoOptions(offerId, STEP_MS, signal),
            getActiveOfferIds([offerId], STEP_MS),
          ]),
        signal,
        READ_MS,
      );
      options = read;
      active = activeIds.has(offerId);
    } catch (error) {
      if (mayBeOn) throw error;
      throw refusalOf(error, offerId) ?? new RetryableError(reasonOf(error));
    }

    if (own && mayBeOn) {
      const result = await resume(item, context, own.data, options);
      if (result) return result;
      if (!isSettled(own.data, context.decidedBy))
        throw new Error("The previous paid request may still be on its way");
      version = await markOff(ref, own.version);
    }
    if (options.basePackage || options.pendingPackage)
      return {
        text: ALREADY_HIGHLIGHTED_RESULT,
        href: allegroOfferUrl(offerId),
      };
    if (!active)
      throw new DataError(
        "Oferta nie jest aktywna na Allegro.",
        fixOnAllegro(offerId),
      );

    refuseLateRequest(item, signal);
    const intent = intentOf(offerId, context);
    let intentVersion: Version;
    try {
      const write = await within(
        () =>
          version
            ? ref.update({ ...intent }, { lastUpdateTime: version })
            : ref.create(intent),
        signal,
        STEP_MS,
      );
      intentVersion = write.writeTime;
    } catch (error) {
      logError("promotions.highlight.intent", error, ref.id);
      throw new RetryableError("Nie udało się zapisać wyróżnienia w panelu.");
    }

    let acknowledged = false;
    try {
      refuseLateRequest(item, signal);
      // Nothing may come between the check above and this call, see the top of the file.
      await switchHighlightOn(offerId, CHANGE_MS, signal);
      acknowledged = true;
    } catch (error) {
      const refusal =
        error instanceof RetryableError ? error : refusalOf(error, offerId);
      if (refusal) {
        await markOff(ref, intentVersion);
        throw refusal;
      }
      logError("promotions.highlight.change", error, ref.id);
    }
    // A package in the POST response may still disappear. Never remove a pending package.
    await delay(ACTIVATION_MS, undefined, { signal });
    const activePackage = await readPackage(offerId, signal);
    if (!acknowledged && (!activePackage || !isOurPackage(activePackage)))
      throw new Error("Allegro did not confirm the paid request");
    return finish(item, context, activePackage);
  },

  /**
   * The engine skips `perform` after "done", so with our own intent and a running package this must finish the job:
   * verify activation, switch renewal off and save the history. An inconclusive check must not authorize payment.
   */
  async verify(item, context) {
    const ref = highlightRef(context.actionId, item.key);
    const own = await within(() => readHighlight(ref), context.signal, STEP_MS);
    // The intent is saved before the paid request, so without one nothing was sent.
    if (!own || own.data.state === "off") return { status: "not_done" };

    const options = await within(
      () => getPromoOptions(item.key, STEP_MS, context.signal),
      context.signal,
      STEP_MS,
    ).catch((error) => {
      logError("promotions.highlight.verify", error, ref.id);
      return null;
    });
    const result = await resume(item, context, own.data, options);
    if (result) return { status: "done", result };
    if (!options || !isSettled(own.data, context.decidedBy))
      return { status: "unknown" };
    await markOff(ref, own.version);
    return { status: "not_done" };
  },

  /** Repeats only the end of the renewal, never the paid request. */
  async resolveWarning(item, { actionId, signal }) {
    const ref = highlightRef(actionId, item.key);
    const options = await within(
      () => getPromoOptions(item.key, STEP_MS, signal),
      signal,
      STEP_MS,
    );
    await confirmEnd(ref, item.key, options, signal);
  },
};

/** Only an active package with a confirmed end can clear the warning. */
export async function confirmEnd(
  ref: HighlightRef,
  offerId: string,
  options: PromoOptions,
  signal: AbortSignal,
): Promise<void> {
  if (!isActivePackage(options))
    throw new AppError(
      "CONFLICT",
      "Allegro nie potwierdza aktywnego wyróżnienia. Sprawdź ofertę na Allegro.",
    );
  const last = await endRenewal(offerId, options, signal);
  if (!endsWithoutRenewal(last))
    throw new AppError(
      "EXTERNAL",
      "Allegro nie potwierdziło wyłączenia odnowienia. Spróbuj ponownie za chwilę albo wyłącz je na Allegro.",
    );
  await save(ref, fieldsOf(last, true));
}

/** `emphasized10d` runs, or waits for the end of another package. Ours only together with our document. */
export const isOurPackage = ({
  basePackage,
  pendingPackage,
}: PromoOptions): boolean =>
  [basePackage?.id, pendingPackage?.id].includes(HIGHLIGHT_PACKAGE_ID);

/**
 * Whether a missing package means that the paid request bought nothing: never while it may still be on its way, and when
 * the highlight could have already ended, only if a person chose "Nie wykonało się, ponów".
 */
export const isSettled = (
  highlight: PromotionHighlight,
  decidedBy?: Person,
): boolean =>
  ageOf(highlight) >= ACTIVATION_MS &&
  (!mayHaveEnded(highlight) || decidedBy !== undefined);

/** The intent is so old that a highlight bought by it would be over. */
export const mayHaveEnded = (highlight: PromotionHighlight): boolean =>
  ageOf(highlight) >= HIGHLIGHT_MS;

const ageOf = ({ intentAt }: PromotionHighlight): number =>
  Date.now() - Date.parse(intentAt ?? "");

/**
 * Not bought, or an old intent that nobody can settle any more: if it was bought, the billing adds its own document.
 * Saved only over `version`, so a newer state stays. Returns the version after the write.
 */
export const markOff = (
  ref: HighlightRef,
  version: Version,
): Promise<Version> => save(ref, { state: "off" }, version);

// ---------- Steps ----------

const highlightRef = (actionId: string, offerId: string): HighlightRef =>
  adminDB
    .collection(PROMOTION_HIGHLIGHTS_COLLECTION)
    .doc(`${actionId}_${offerId}`);

async function readHighlight(ref: HighlightRef): Promise<OwnHighlight | null> {
  const snapshot = await ref.get();
  return snapshot.updateTime
    ? {
        data: snapshot.data() as PromotionHighlight,
        version: snapshot.updateTime,
      }
    : null;
}

/** Resume an existing purchase without repeating CHANGE. */
async function resume(
  item: ActionItem,
  context: Context,
  own: PromotionHighlight,
  options: PromoOptions | null,
): Promise<PerformResult | null> {
  if (own.state === "on" && own.expiryConfirmed)
    return resultOf(item.key, { endsAt: own.endsAt, confirmed: true });
  if (own.state !== "on" && (!options || !isOurPackage(options))) return null;
  // A retry can arrive only one minute after a lost response. Wait out the remaining activation time.
  const remaining = ACTIVATION_MS - ageOf(own);
  if (remaining > 0) {
    await delay(remaining, undefined, { signal: context.signal });
    options = await readPackage(item.key, context.signal);
  }
  return finish(item, context, options);
}

function isActivePackage(
  options: PromoOptions | null,
): options is PromoOptions & {
  basePackage: { id: typeof HIGHLIGHT_PACKAGE_ID };
} {
  return options?.basePackage?.id === HIGHLIGHT_PACKAGE_ID;
}

async function readPackage(offerId: string, signal: AbortSignal) {
  try {
    return await within(
      () => getPromoOptions(offerId, STEP_MS, signal),
      signal,
      STEP_MS,
    );
  } catch (error) {
    logError("promotions.highlight.read", error, offerId);
    return null;
  }
}

async function finish(
  item: ActionItem,
  context: Context,
  seen: PromoOptions | null,
): Promise<PerformResult> {
  const last = isActivePackage(seen)
    ? await endRenewal(item.key, seen, context.signal)
    : seen;
  if (!isActivePackage(last)) {
    logError(
      "promotions.highlight.activation",
      new Error(
        `Unconfirmed package: stage=${isActivePackage(seen) ? "after-remove" : "after-change"}, response=${last !== null}, base=${last?.basePackage?.id ?? "-"}, pending=${last?.pendingPackage?.id ?? "-"}`,
      ),
      item.key,
    );
    // A normal exception would allow the engine to send another paid CHANGE.
    throw new DataError(
      "Allegro nie potwierdza aktywnego wyróżnienia. Sprawdź ofertę i rozliczenia przed ponowieniem.",
      fixOnAllegro(item.key),
    );
  }
  const confirmed = endsWithoutRenewal(last);
  await save(highlightRef(context.actionId, item.key), {
    ...fieldsOf(last, confirmed),
    decidedBy: context.decidedBy ?? null,
  });
  return resultOf(item.key, {
    endsAt: last.basePackage.validTo ?? null,
    renewsAt: last.basePackage.nextCycleDate ?? null,
    confirmed,
  });
}

/** Retry only a failed request and only after a fresh read still shows a paid renewal. */
async function endRenewal(
  offerId: string,
  seen: PromoOptions,
  signal: AbortSignal,
): Promise<PromoOptions | null> {
  if (endsWithoutRenewal(seen)) return seen;
  const deadline = Date.now() + RENEWAL_MS;
  for (let tries = 0; ; tries++) {
    let failed = false;
    try {
      await within(
        () => switchRenewalOff(offerId, STEP_MS, signal),
        signal,
        STEP_MS,
      );
    } catch (error) {
      failed = true;
      logError("promotions.highlight.renewal", error, offerId);
    }
    const last = await readPackage(offerId, signal);
    const pause = (tries + 1) * 1000;
    if (
      !failed ||
      !isActivePackage(last) ||
      !last.basePackage.nextCycleDate ||
      tries + 1 >= RENEWAL_ATTEMPTS ||
      Date.now() + pause + 2 * STEP_MS > deadline
    )
      return last;
    await delay(pause, undefined, { signal });
  }
}

function resultOf(
  offerId: string,
  state: {
    endsAt: string | null;
    renewsAt?: string | null;
    confirmed: boolean;
  },
): PerformResult {
  const href = allegroOfferUrl(offerId);
  if (state.confirmed)
    return {
      text: state.endsAt ? `Włączone do ${day(state.endsAt)}` : "Włączone",
      href,
    };
  return {
    text: "Włączone",
    href,
    warning: {
      text: state.renewsAt
        ? `Włączone, ale odnowi się płatnie ${day(state.renewsAt)}`
        : "Włączone, ale wygaśnięcie niepotwierdzone",
      buttonLabel: RETRY_RENEWAL,
    },
  };
}

/** "25.12.2026" in Warsaw. */
const day = (time: string): string =>
  warsawDate(new Date(time)).split("-").reverse().join(".");

// ---------- History ----------

function intentOf(
  offerId: string,
  { actionId, settings, decidedBy }: Context,
): PromotionHighlight {
  const offer = settings.offers[offerId];
  return {
    offerId,
    colourId: offer?.colourId ?? null,
    size: offer?.size ?? null,
    state: "intent",
    intentAt: new Date().toISOString(),
    startsAt: null,
    endsAt: null,
    expiryConfirmed: false,
    expiryConfirmedAt: null,
    source: "panel",
    costGrosze: null,
    actionId,
    decidedBy: decidedBy ?? null,
  };
}

/**
 * Call it right after the answer of Allegro: the confirmation gets the current time. The dates only of our package, and
 * only when known: the refresh may have saved them already.
 */
function fieldsOf(
  options: PromoOptions | null,
  expiryConfirmed: boolean,
): Partial<PromotionHighlight> {
  const base =
    options?.basePackage?.id === HIGHLIGHT_PACKAGE_ID
      ? options.basePackage
      : null;
  return {
    state: "on",
    expiryConfirmed,
    expiryConfirmedAt: expiryConfirmed ? new Date().toISOString() : null,
    costGrosze: HIGHLIGHT_COST_GROSZE,
    ...(base && {
      startsAt: base.validFrom,
      endsAt: base.validTo ?? base.nextCycleDate,
    }),
  };
}

/**
 * Best effort, never throws: what happened at Allegro is already known, and the refresh of the data completes a document
 * left as an intent. Runs also after the abort, so a known outcome is not lost.
 */
async function save<V extends Version | undefined>(
  ref: HighlightRef,
  fields: Partial<PromotionHighlight>,
  version?: V,
): Promise<Version | V> {
  try {
    const write = await within(
      () =>
        ref.update({ ...fields }, version ? { lastUpdateTime: version } : {}),
      null,
      STEP_MS,
    );
    return write.writeTime;
  } catch (error) {
    logError("promotions.highlight.history", error, ref.id);
    return version as V;
  }
}

// ---------- Limits and errors ----------

/** Throws RetryableError when a paid request sent now could leave late or not leave time to switch the renewal off. */
function refuseLateRequest(item: ActionItem, signal: AbortSignal): void {
  // The engine aborts this long before the end of the claim (`deadline`), after which another worker may take over.
  const abortsAt = (item.deadline ?? 0) - (CLAIM_MS - PERFORM_LIMIT_MS);
  if (signal.aborted || abortsAt - Date.now() < AFTER_INTENT_MS)
    throw new RetryableError("Allegro odpowiadało zbyt wolno");
  if (!hasTokenInMemory(CHANGE_MS))
    throw new RetryableError("Połączenie z Allegro właśnie się odnawia");
}

/**
 * Allegro answered and surely did nothing: 429 and 401 (the client forgets the token, so the next attempt reads a new
 * one) may be repeated, other refusals will be the same. Null for everything that leaves the outcome open: no answer,
 * a timeout, a conflict with a change in progress, a 5xx.
 */
function refusalOf(
  error: unknown,
  offerId: string,
): DataError | RetryableError | null {
  if (!(error instanceof AllegroError)) return null;
  const { status, message } = error;
  if (status === 429 || status === 401) return new RetryableError(message);
  if (status < 400 || status >= 500 || status === 408 || status === 409)
    return null;
  return new DataError(message, fixOnAllegro(offerId));
}

/** Of a failure before anything was sent. The message of a token error says what to do. */
const reasonOf = (error: unknown): string =>
  error instanceof AppError && !(error instanceof AllegroError)
    ? error.message
    : NO_ANSWER;

const fixOnAllegro = (offerId: string) => ({
  key: `allegro-${offerId}`,
  label: "Otwórz ofertę na Allegro",
  href: allegroOfferUrl(offerId),
});

/**
 * Stops waiting after `ms` or when the signal aborts. The call itself may go on, so never use it for the paid request:
 * a read, the end of a renewal and a write of the history do no harm when they arrive late.
 */
function within<T>(
  call: () => Promise<T>,
  signal: AbortSignal | null,
  ms: number,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(new Error("Out of time"));
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error("Out of time"));
    const timer = setTimeout(stop, ms);
    signal?.addEventListener("abort", stop, { once: true });
    call()
      .then(resolve, reject)
      .finally(() => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
      });
  });
}
