import "server-only";

import type { Actor } from "@/server/auth/permissions";
import { authorize } from "@/server/auth/permissions";
import { getActiveItems } from "@/server/background-actions/service";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { warsawDate } from "../rules/dates";
import { pickProposals } from "../rules/proposals";
import { seasonIndex } from "../rules/season";
import {
  HIGHLIGHT_COST_GROSZE,
  HIGHLIGHT_DAYS,
  HIGHLIGHT_OPERATION_TYPE,
  PROMOTION_HIGHLIGHTS_COLLECTION,
  type PromotionColour,
  type PromotionHighlight,
  type PromotionView,
  type RenewalWarning,
} from "../schemas";
import { readRefreshState } from "./refresh";
import { readSnapshot } from "./snapshot";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/**
 * A highlight of the panel that began this long before `fetchedAt` or later is put on the page again: the refresh may
 * have read Allegro just before it was switched on.
 */
const OVERLAY_MARGIN_MS = 15 * MINUTE_MS;

type StoredHighlight = PromotionHighlight & { id: string };

/**
 * The last complete data with today's proposals. The highlights switched on from the panel after `fetchedAt` are added,
 * so an offer never comes back as not highlighted. Without any data yet it returns `data: null`, it does not throw.
 */
export async function getPromotionView(actor: Actor): Promise<PromotionView> {
  authorize(actor, "panel.access");

  const now = new Date();
  const date = warsawDate(now);
  const [snapshot, refresh] = await Promise.all([
    readSnapshot(),
    readRefreshState(),
  ]);
  if (!snapshot) {
    return {
      date,
      data: null,
      refresh,
      colours: [],
      proposals: { fresh: [], proven: [] },
      warnings: {
        renewals: [],
        categoriesWithoutSeason: [],
        billingAccess: true,
      },
    };
  }

  const fetchedAt = Date.parse(snapshot.fetchedAt);
  const [recent, intents, confirmed, activeItems] = await Promise.all([
    getDocumentsFromAdminDB<PromotionHighlight>(
      PROMOTION_HIGHLIGHTS_COLLECTION,
      (ref) =>
        ref.where(
          "intentAt",
          ">=",
          new Date(fetchedAt - OVERLAY_MARGIN_MS).toISOString(),
        ),
    ),
    getDocumentsFromAdminDB<PromotionHighlight>(
      PROMOTION_HIGHLIGHTS_COLLECTION,
      (ref) => ref.where("state", "==", "intent"),
    ),
    // Allegro confirmed the end after the data was read: a renewal in the data is out of date. A confirmation from
    // before it hides nothing, because the renewal may have been switched on again at Allegro since.
    getDocumentsFromAdminDB<PromotionHighlight>(
      PROMOTION_HIGHLIGHTS_COLLECTION,
      (ref) => ref.where("expiryConfirmedAt", ">", snapshot.fetchedAt),
    ),
    getActiveItems(HIGHLIGHT_OPERATION_TYPE),
  ]);
  const confirmedAt = new Map<string, number>();
  for (const { offerId, expiryConfirmedAt } of confirmed) {
    const time = Date.parse(expiryConfirmedAt ?? "");
    confirmedAt.set(offerId, Math.max(time, confirmedAt.get(offerId) ?? 0));
  }
  const renewals = snapshot.renewals.filter(
    (warning) => !confirmedAt.has(warning.offerId),
  );
  const panel = [
    ...new Map([...recent, ...intents].map((d) => [d.id, d])).values(),
  ].filter((doc) => doc.source === "panel" && doc.state !== "off");

  const colours = withPanelHighlights(
    snapshot.colours,
    panel.filter(
      (doc) =>
        doc.intentAt !== null &&
        Date.parse(doc.intentAt) >= fetchedAt - OVERLAY_MARGIN_MS,
    ),
  );
  return {
    date,
    data: {
      fetchedAt: snapshot.fetchedAt,
      ageDays: Math.floor((now.getTime() - fetchedAt) / DAY_MS),
    },
    refresh,
    colours,
    proposals: pickProposals(colours, date),
    warnings: {
      renewals: [
        ...renewals,
        ...unsettledPanelWarnings({
          // A confirmation settles only the attempts before it, not a newer one for the same offer.
          panel: panel.filter(
            (doc) =>
              Date.parse(doc.intentAt ?? "") >=
              (confirmedAt.get(doc.offerId) ?? 0),
          ),
          known: new Set(renewals.map((w) => w.offerId)),
          activeItems,
          colours,
          fetchedAt,
        }),
      ],
      categoriesWithoutSeason: categoriesWithoutSeason(colours, date),
      billingAccess: snapshot.billingAccess,
    },
  };
}

/** Marks the offers of the panel highlights as highlighted, and their colours as running. */
function withPanelHighlights(
  colours: PromotionColour[],
  docs: StoredHighlight[],
): PromotionColour[] {
  if (docs.length === 0) return colours;
  const byOffer = new Map(docs.map((doc) => [doc.offerId, doc]));
  return colours.map((colour) => {
    const switchedOn = colour.sizes.flatMap((size) => {
      const doc = size.offerId ? byOffer.get(size.offerId) : undefined;
      return doc ? [{ size, doc }] : [];
    });
    if (switchedOn.length === 0) return colour;

    const ends = switchedOn.map(({ doc }) =>
      warsawDate(
        new Date(
          Date.parse(doc.endsAt ?? doc.startsAt ?? doc.intentAt ?? "") +
            (doc.endsAt ? 0 : HIGHLIGHT_DAYS * DAY_MS),
        ),
      ),
    );
    const known =
      colour.highlight?.state === "running" ? colour.highlight : null;
    return {
      ...colour,
      highlight: {
        state: "running" as const,
        endsOn:
          [...ends, ...(known?.endsOn ? [known.endsOn] : [])].sort().at(-1) ??
          null,
        // It began after the data was read: nothing sold during it yet.
        sales: known?.sales ?? 0,
      },
      sizes: colour.sizes.map((size) =>
        switchedOn.some((on) => on.size === size)
          ? { ...size, highlighted: true }
          : size,
      ),
    };
  });
}

/**
 * Highlights of the panel that nobody has settled: `intent` (perhaps bought) or `on` without the end confirmed, whose
 * offer is in no active background action. The renewal may be running, and no one is switching it off.
 */
function unsettledPanelWarnings(input: {
  panel: StoredHighlight[];
  known: Set<string>;
  activeItems: Record<string, string>;
  colours: PromotionColour[];
  fetchedAt: number;
}): RenewalWarning[] {
  const names = new Map<string, string>();
  for (const colour of input.colours) {
    for (const size of colour.sizes) {
      if (size.offerId) {
        names.set(
          size.offerId,
          `${colour.model}, ${colour.colour}, rozmiar ${size.size}`,
        );
      }
    }
  }
  return input.panel
    .filter(
      (doc) =>
        !input.known.has(doc.offerId) &&
        !(doc.offerId in input.activeItems) &&
        (doc.state === "intent" ||
          (doc.state === "on" &&
            !doc.expiryConfirmed &&
            doc.intentAt !== null &&
            Date.parse(doc.intentAt) >= input.fetchedAt - OVERLAY_MARGIN_MS)),
    )
    .map((doc) => ({
      offerId: doc.offerId,
      name: names.get(doc.offerId) ?? `Oferta ${doc.offerId}`,
      renewsOn: doc.endsAt ? warsawDate(new Date(doc.endsAt)) : null,
      costGrosze: doc.costGrosze ?? HIGHLIGHT_COST_GROSZE,
      source: "panel" as const,
    }));
}

/** The categories of the colours that the season sheet does not know, once each, and colours with no category. */
function categoriesWithoutSeason(
  colours: PromotionColour[],
  date: string,
): string[] {
  const names = new Set<string>();
  for (const { category } of colours) {
    if (!category) names.add("Bez kategorii");
    else if (seasonIndex(category, date) === null) {
      names.add(`${category.name} (${category.rootCategory})`);
    }
  }
  return [...names].sort();
}
