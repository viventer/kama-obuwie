import "server-only";

import type {
  AllegroHighlightCharge,
  AllegroPromoOption,
} from "@/integrations/allegro/promotions";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { warsawDate } from "../rules/dates";
import {
  type ColourHighlight,
  PROMOTION_HIGHLIGHTS_COLLECTION,
  type PromotionHighlight,
  PromotionHighlightSchema,
} from "../schemas";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/**
 * Two records of one highlight differ in time: the billing entry comes about 10 s after the request and is written
 * after about a minute, and the panel saves its time from the answer. A record this close in time is the same highlight.
 */
const SAME_HIGHLIGHT_MS = 5 * MINUTE_MS;
/** How long before the first answer of Allegro the panel saves its `intent`. */
const INTENT_LEAD_MS = 60 * MINUTE_MS;
/** Highlights that follow each other without a break form one run of a colour. */
const RUN_GAP_MS = 60 * MINUTE_MS;
/** `FEA` lasts 10 days, `FE1` (flexible) one day. */
const CHARGE_DAYS = { FEA: 10, FE1: 1 } as const;
const ALREADY_EXISTS = 6;

export type Period = {
  offerId: string;
  /** The colour at the time of the highlight: its offer may have been listed again under another id. */
  colourId: string | null;
  start: number;
  /** Null: the end is not known. */
  end: number | null;
};

type StoredHighlight = PromotionHighlight & { id: string };

/** A highlight seen on Allegro, in the billing or in the list of promotion options. */
type Seen = {
  offerId: string;
  source: "allegro" | "billing";
  start: number;
  end: number | null;
  /** Allegro states that it ends without a renewal. */
  confirmed: boolean;
  costGrosze: number | null;
};

const iso = (ms: number) => new Date(ms).toISOString();

/** A base package that has not ended: running, or renewing. */
export function isRunning(
  option: AllegroPromoOption | undefined,
  now: number,
): boolean {
  const pkg = option?.basePackage;
  return !!pkg && (pkg.validTo === null || Date.parse(pkg.validTo) > now);
}

/** Allegro confirms the end: the 10-day package with an end, without a next cycle and without a pending change. */
export const endsWithoutRenewal = (option: AllegroPromoOption): boolean =>
  option.basePackage?.id === "emphasized10d" &&
  option.basePackage.validTo !== null &&
  option.basePackage.nextCycleDate === null &&
  !option.hasPendingChanges;

async function readStored(since: number): Promise<StoredHighlight[]> {
  const [recent, intents] = await Promise.all([
    getDocumentsFromAdminDB<PromotionHighlight>(
      PROMOTION_HIGHLIGHTS_COLLECTION,
      (ref) => ref.where("startsAt", ">=", iso(since)),
    ),
    getDocumentsFromAdminDB<PromotionHighlight>(
      PROMOTION_HIGHLIGHTS_COLLECTION,
      (ref) => ref.where("state", "==", "intent"),
    ),
  ]);
  return [...new Map([...recent, ...intents].map((d) => [d.id, d])).values()];
}

/**
 * Brings the history (`promotionHighlights`) up to date with what Allegro shows, and returns the periods of the
 * highlights. A highlight found running completes the document of the panel, or is added with the source `allegro`;
 * a charge adds one with the source `billing` unless it is the same highlight. Nothing is overwritten that is already
 * set: the operation of the panel saves its fields at the same time.
 */
export async function syncHistory(input: {
  now: number;
  /** Charges and documents older than this are not read. */
  since: number;
  promo: AllegroPromoOption[];
  /** Null: no access to the billing. */
  charges: AllegroHighlightCharge[] | null;
  slots: Map<string, { colourId: string; size: string }>;
}): Promise<{ periods: Period[]; panelOfferIds: Set<string> }> {
  const { now, since } = input;
  const stored = await readStored(since);
  const byOffer = new Map<string, StoredHighlight[]>();
  const remember = (doc: StoredHighlight) =>
    byOffer.set(doc.offerId, [...(byOffer.get(doc.offerId) ?? []), doc]);
  for (const doc of stored) remember(doc);

  const seen: Seen[] = [];
  for (const option of input.promo) {
    const pkg = option.basePackage;
    // Without a start there is nothing to put in the history. The offer still counts as highlighted.
    if (!pkg?.validFrom) continue;
    const start = Date.parse(pkg.validFrom);
    const end = pkg.validTo ? Date.parse(pkg.validTo) : null;
    if (start < since && !isRunning(option, now)) continue;
    seen.push({
      offerId: option.offerId,
      source: "allegro",
      start,
      end,
      confirmed: endsWithoutRenewal(option),
      costGrosze: null,
    });
  }
  for (const charge of input.charges ?? []) {
    const start = Date.parse(charge.occurredAt);
    seen.push({
      offerId: charge.offerId,
      source: "billing",
      start,
      end: start + CHARGE_DAYS[charge.type] * DAY_MS,
      confirmed: false,
      costGrosze: charge.amountGrosze,
    });
  }

  const panelOfferIds = new Set<string>();
  const writer = adminDB.bulkWriter();
  const failures: unknown[] = [];
  const collection = adminDB.collection(PROMOTION_HIGHLIGHTS_COLLECTION);
  const updates: Promise<void>[] = [];

  // Allegro's own times first, so a charge of a running highlight finds the document made for it.
  for (const found of [...seen].sort((a, b) =>
    a.source === b.source ? 0 : a.source === "allegro" ? -1 : 1,
  )) {
    const docs = byOffer.get(found.offerId) ?? [];
    const same = docs.find(
      (doc) =>
        doc.startsAt !== null &&
        Math.abs(Date.parse(doc.startsAt) - found.start) <= SAME_HIGHLIGHT_MS,
    );
    // The panel saves `intent` before it asks Allegro, so the highlight it started has no start yet.
    const intent =
      found.source === "allegro"
        ? docs
            .filter(
              (doc) =>
                doc.state === "intent" &&
                doc.startsAt === null &&
                doc.intentAt !== null &&
                found.start - Date.parse(doc.intentAt) >= -SAME_HIGHLIGHT_MS &&
                found.start - Date.parse(doc.intentAt) <= INTENT_LEAD_MS,
            )
            .sort((a, b) =>
              (b.intentAt ?? "").localeCompare(a.intentAt ?? ""),
            )[0]
        : undefined;
    const existing = same ?? intent;

    if (existing) {
      if (existing.source === "panel") panelOfferIds.add(found.offerId);
      const patch = patchFor(existing, found, now);
      if (Object.keys(patch).length > 0) {
        // The next record of the same highlight, e.g. its charge, must find the start that was just set.
        Object.assign(existing, patch);
        updates.push(complete(existing.id, found, now));
      }
      continue;
    }

    const slot = input.slots.get(found.offerId);
    const doc = PromotionHighlightSchema.parse({
      offerId: found.offerId,
      colourId: slot?.colourId ?? null,
      size: slot?.size ?? null,
      state: "on",
      intentAt: null,
      startsAt: iso(found.start),
      endsAt: found.end === null ? null : iso(found.end),
      expiryConfirmed:
        found.source === "billing"
          ? found.end !== null && found.end <= now
          : found.confirmed,
      expiryConfirmedAt: found.confirmed ? iso(now) : null,
      source: found.source,
      costGrosze: found.costGrosze,
      actionId: null,
      decidedBy: null,
    } satisfies PromotionHighlight);
    const id = `${found.source}_${found.offerId}_${Math.floor(found.start / 1000)}`;
    remember({ ...doc, id });
    writer.create(collection.doc(id), doc).catch((error: { code?: number }) => {
      if (error.code !== ALREADY_EXISTS) failures.push(error);
    });
  }

  // A highlight with no end whose package no longer runs ended at some moment since the last look. The whole list of
  // promotion options was read (or the refresh failed), so a package that is not there has ended. One that began after
  // the refresh did is not on the list yet: it is left alone.
  const promoById = new Map(input.promo.map((o) => [o.offerId, o]));
  for (const docs of byOffer.values()) {
    for (const doc of docs) {
      if (
        doc.state === "on" &&
        doc.endsAt === null &&
        doc.startsAt !== null &&
        Date.parse(doc.startsAt) < now &&
        !isRunning(promoById.get(doc.offerId), now)
      ) {
        updates.push(endNow(doc.id, now));
      }
    }
  }

  await Promise.all(updates);
  await writer.close();
  if (failures.length > 0) throw failures[0];

  const current = await readStored(since);
  return {
    periods: current.flatMap((doc) =>
      doc.state === "off" || doc.startsAt === null
        ? []
        : [
            {
              offerId: doc.offerId,
              colourId: doc.colourId,
              start: Date.parse(doc.startsAt),
              end: doc.endsAt === null ? null : Date.parse(doc.endsAt),
            },
          ],
    ),
    panelOfferIds,
  };
}

/** What Allegro adds to a document: only fields it does not have yet, so what the panel saved stays. */
function patchFor(
  doc: PromotionHighlight,
  found: Seen,
  now: number,
): Partial<PromotionHighlight> {
  const patch: Partial<PromotionHighlight> = {};
  // A time from Allegro replaces the approximate one of a charge.
  const replacesCharge = doc.source === "billing" && found.source === "allegro";
  if (doc.startsAt === null || replacesCharge)
    patch.startsAt = iso(found.start);
  if (found.end !== null && (doc.endsAt === null || replacesCharge)) {
    patch.endsAt = iso(found.end);
  }
  if (found.source === "allegro" && doc.state === "intent") patch.state = "on";
  if (found.confirmed && (!doc.expiryConfirmed || !doc.expiryConfirmedAt)) {
    patch.expiryConfirmed = true;
    patch.expiryConfirmedAt = iso(now);
  }
  if (found.costGrosze !== null && doc.costGrosze === null) {
    patch.costGrosze = found.costGrosze;
  }
  // Same values: nothing to write.
  return Object.fromEntries(
    Object.entries(patch).filter(
      ([key, value]) => doc[key as keyof PromotionHighlight] !== value,
    ),
  );
}

/** Applies `patchFor` to the document as it is now, in a transaction. */
function complete(id: string, found: Seen, now: number): Promise<void> {
  const ref = adminDB.collection(PROMOTION_HIGHLIGHTS_COLLECTION).doc(id);
  return adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const patch = patchFor(snap.data() as PromotionHighlight, found, now);
    if (Object.keys(patch).length > 0) tx.update(ref, patch);
  });
}

/** Sets the end of a highlight to `now`, unless something has set it in the meantime. */
function endNow(id: string, now: number): Promise<void> {
  const ref = adminDB.collection(PROMOTION_HIGHLIGHTS_COLLECTION).doc(id);
  return adminDB.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data()?.endsAt === null) {
      tx.update(ref, { endsAt: iso(now) });
    }
  });
}

/**
 * The last highlight of a colour. `running` has the `validTo` of each size that is highlighted now (null: renewing).
 * `salesBetween` counts the orders of the whole colour. Highlights that follow each other are one run, so a renewed
 * highlight is judged by the whole time it ran.
 */
export function colourHighlight(input: {
  periods: Period[];
  running: (string | null)[];
  /** Some offer of the colour is on the list of promotion options: it was highlighted once. */
  everListed: boolean;
  salesBetween: (from: number, to: number) => number;
  now: number;
  /** The start of the order data. */
  ordersFrom: number;
}): ColourHighlight | null {
  const { now, ordersFrom } = input;
  const runs: { start: number; end: number }[] = [];
  for (const period of [...input.periods].sort((a, b) => a.start - b.start)) {
    const end = Math.min(period.end ?? now, now);
    const last = runs.at(-1);
    if (last && period.start <= last.end + RUN_GAP_MS) {
      last.end = Math.max(last.end, end);
    } else {
      runs.push({ start: period.start, end });
    }
  }
  const last = runs.at(-1);

  if (input.running.length > 0) {
    const ends = input.running.filter((end): end is string => end !== null);
    return {
      state: "running",
      endsOn: ends.length
        ? warsawDate(new Date(Math.max(...ends.map((end) => Date.parse(end)))))
        : null,
      sales: input.salesBetween(Math.max(last?.start ?? now, ordersFrom), now),
    };
  }
  if (last) {
    return {
      state: "ended",
      endedOn: warsawDate(new Date(last.end)),
      sales:
        last.start < ordersFrom
          ? null
          : input.salesBetween(last.start, last.end),
    };
  }
  return input.everListed
    ? { state: "ended", endedOn: null, sales: null }
    : null;
}
