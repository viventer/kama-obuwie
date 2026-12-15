import "server-only";

import {
  getActiveOfferIds,
  getHighlightedOfferIds,
  getPromoOptions,
} from "@/integrations/allegro/promo-options";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getActiveItems,
  startBackgroundAction,
} from "@/server/background-actions/service";
import type { ActionSummary, NewItem } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  type DisableRenewalInput,
  type EnableHighlightsInput,
  HIGHLIGHT_OPERATION_TYPE,
  type HighlightSettings,
  PROMOTION_HIGHLIGHTS_COLLECTION,
  type PromotionHighlight,
} from "../schemas";
import {
  confirmEnd,
  highlightOperation,
  isOurPackage,
  isSettled,
  markOff,
  mayHaveEnded,
} from "./enable-highlight";
import { getPromotionView } from "./queries";

export { highlightOperation } from "./enable-highlight";
export { refreshPromotions, startPromotionsRefresh } from "./refresh";

/** Checks the offers again and starts the background action. Nothing is bought in this call. */
export async function enableHighlights(
  actor: Actor,
  { id, offerIds }: EnableHighlightsInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  const { items, settings } = await describeOffers(actor, offerIds);

  try {
    await requireAvailable(items);
  } catch (error) {
    // The same confirmation sent again: its own action holds or has already highlighted the offers. Asked only now, so
    // an action that started during the check is found too. `startBackgroundAction` returns it and starts nothing.
    if (!(await isStarted(id))) throw error;
  }

  return startBackgroundAction(actor, highlightOperation, {
    id,
    title: "Włączanie wyróżnień",
    items,
    settings,
    groups: [...new Set(items.flatMap(({ group }) => group ?? []))],
  });
}

/**
 * Switches off only the renewal of a running highlight. Safe to repeat. For the warnings of the page
 * (`PromotionView.warnings.renewals`) about highlights of the panel, also those left as `intent`; a highlight from
 * outside the panel is refused. An item of a background action has its own button, `resolveWarning` of F9.
 */
export async function disableRenewal(
  actor: Actor,
  { offerId }: DisableRenewalInput,
): Promise<void> {
  authorize(actor, "panel.access");
  if ((await getActiveItems(HIGHLIGHT_OPERATION_TYPE))[offerId])
    throw new AppError(
      "CONFLICT",
      "Ta oferta jest w trwającej akcji w tle. Poczekaj na jej koniec albo sprawdź ją w zakładce „Akcje w tle”.",
    );

  const snapshot = await adminDB
    .collection(PROMOTION_HIGHLIGHTS_COLLECTION)
    .where("offerId", "==", offerId)
    .get();
  const panel = snapshot.docs
    .map((doc) => ({ doc, highlight: doc.data() as PromotionHighlight }))
    .filter(
      ({ highlight }) =>
        highlight.source === "panel" && highlight.state !== "off",
    )
    .sort((a, b) =>
      (b.highlight.intentAt ?? "").localeCompare(a.highlight.intentAt ?? ""),
    );
  const newest = panel[0];
  const options = await getPromoOptions(offerId, 10_000);

  // Whatever these intents bought is over, and only the newest can own what runs now. Without this their warnings would
  // stay for ever.
  const old = panel.filter(
    (entry) =>
      entry.highlight.state === "intent" &&
      mayHaveEnded(entry.highlight) &&
      !(entry === newest && isOurPackage(options)),
  );
  await Promise.all(old.map(({ doc }) => markOff(doc.ref, doc.updateTime)));
  if (newest && old.includes(newest)) return;

  const ended =
    newest?.highlight.expiryConfirmed &&
    Date.parse(newest.highlight.endsAt ?? "") < Date.now();
  const running = options.basePackage ?? options.pendingPackage;
  if (!newest || (running && (ended || !isOurPackage(options))))
    throw new AppError(
      "CONFLICT",
      "To wyróżnienie nie było włączone z panelu. Wyłącz jego odnowienie na Allegro.",
    );

  const { doc, highlight } = newest;
  if (!running && highlight.state === "intent") {
    // Nothing runs, so nothing renews. Perhaps it was never bought: only a sure answer is saved.
    if (isSettled(highlight)) await markOff(doc.ref, doc.updateTime);
    return;
  }
  await confirmEnd(doc.ref, offerId, options, AbortSignal.timeout(90_000));
}

/** Names, pictures and models of the offers from the data of the page, never from the browser. */
async function describeOffers(
  actor: Actor,
  offerIds: string[],
): Promise<{ items: NewItem[]; settings: HighlightSettings }> {
  const { colours } = await getPromotionView(actor);
  const known = new Map(
    colours.flatMap((colour) =>
      colour.sizes.map(({ offerId, size }) => [offerId, { colour, size }]),
    ),
  );
  const items: NewItem[] = [];
  const settings: HighlightSettings = { offers: {} };
  for (const offerId of offerIds) {
    const offer = known.get(offerId);
    if (!offer)
      throw new AppError(
        "CONFLICT",
        "Wybranej oferty nie ma już w danych. Odśwież stronę i wybierz oferty jeszcze raz.",
      );
    const { colour, size } = offer;
    items.push({
      key: offerId,
      name: `${colour.model}, ${colour.colour}, rozmiar ${size}`,
      description: colour.name,
      group: colour.model,
      imageUrl: colour.imageUrl ?? undefined,
      href: `/admin-panel/offers/${colour.id}`,
    });
    settings.offers[offerId] = { colourId: colour.id, size };
  }
  return { items, settings };
}

/** Asks Allegro, because the data of the page can be a day old. Two requests for any number of offers. */
async function requireAvailable(items: NewItem[]): Promise<void> {
  const [highlighted, active] = await Promise.all([
    getHighlightedOfferIds(),
    getActiveOfferIds(items.map(({ key }) => key)),
  ]);
  const problems = [
    {
      title: "Już wyróżnione",
      items: items.filter(({ key }) => highlighted.has(key)),
    },
    {
      title: "Nieaktywne na Allegro",
      items: items.filter(({ key }) => !active.has(key)),
    },
  ].filter((problem) => problem.items.length > 0);
  if (problems.length === 0) return;
  const details = problems
    .map(
      ({ title, items }) =>
        `${title}: ${items.map(({ name }) => name).join("; ")}.`,
    )
    .join(" ");
  throw new AppError(
    "CONFLICT",
    `Nic nie włączono, bo oferty zmieniły się w międzyczasie. ${details} Odśwież dane i wybierz oferty jeszcze raz.`,
  );
}

/**
 * Whether the action of this confirmation exists: its offers are locked, or one has a document, which is saved before
 * the paid request. The locks first: they are released only after the document is saved.
 */
async function isStarted(actionId: string): Promise<boolean> {
  const locks = await getActiveItems(HIGHLIGHT_OPERATION_TYPE);
  if (Object.values(locks).includes(actionId)) return true;
  const snapshot = await adminDB
    .collection(PROMOTION_HIGHLIGHTS_COLLECTION)
    .where("actionId", "==", actionId)
    .limit(1)
    .get();
  return !snapshot.empty;
}
