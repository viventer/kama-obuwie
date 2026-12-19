/**
 * What `publish.ts` has to know before it changes anything on Allegro (spec §3.4, points 1 and 2): the proposal, the
 * fresh offers, the fresh bundles and the reasons to refuse. Nothing here changes a bundle.
 *
 * All questions about bundles concern only the offers of one part. The other part of a split model has a bundle of its
 * own, which must not stop this one.
 */
import "server-only";

import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";
import {
  type AllegroOfferState,
  fetchOfferProductIds,
  fetchOffersById,
} from "@/integrations/allegro/bundle-offers";
import {
  type AllegroBundle,
  type AllegroBundleSummary,
  fetchBundle,
  fetchBundles,
} from "@/integrations/allegro/flexible-bundles";
import { mapWithConcurrency } from "@/modules/offers/concurrency";
import { sanitizeReason } from "@/server/background-actions/errors";
import {
  type AutomaticBundle,
  type BundleCategory,
  type BundleModel,
  MAX_OFFERS_IN_SLOT,
  MIN_CATEGORIES,
  type Proposal,
  type ProposalPart,
  type PublishSettingsSchema,
  parsePartItemKey,
} from "../schemas";
import {
  markAutomaticBundleDeleted,
  markAutomaticBundleGone,
  readBundles,
} from "./store";

/** Requests at once for one bundle. F9 publishes three bundles at once. */
const CONCURRENCY = 10;
export const PAUSE_MS = 1000;
/** A bundle deleted a moment ago may still be displayed: up to 1 s on the sandbox (api-notes.md, rule 3). */
const RELEASE_READS = 5;
/** The date of a bundle comes from the clock of Allegro, the date of the check from ours. */
const CLOCK_TOLERANCE_MS = 5 * 60_000;

/** One part of a proposal, read again in every attempt. */
export type Job = {
  checkId: string;
  /** The run of the automation whose snapshot it comes from. None: the list of the panel. */
  runId?: string;
  checkedAt: number;
  proposal: Proposal;
  part: ProposalPart;
  /** Offer id → "Domisia 340 czarny 41", from the data of the check. */
  names: Map<string, string>;
};

/** Null: the check was replaced or has expired, or it has no such part. */
export async function loadJob(
  {
    checkId,
    runId,
  }: Pick<z.output<typeof PublishSettingsSchema>, "checkId" | "runId">,
  itemKey: string,
): Promise<Job | null> {
  const { key, number } = parsePartItemKey(itemKey);
  const stored = await readBundles(runId);
  if (stored?.check.id !== checkId) return null;
  const proposal = stored.proposals.get(key);
  const part = proposal?.parts.find((item) => item.number === number);
  if (!proposal || !part) return null;
  return {
    checkId,
    runId,
    checkedAt: Date.parse(stored.check.finishedAt),
    proposal,
    part,
    names: new Map([...stored.candidates, proposal.model].flatMap(offerNames)),
  };
}

const offerNames = ({ name, colours }: BundleModel): [string, string][] =>
  colours.flatMap((colour) =>
    colour.offers.map(({ offerId, size }): [string, string] => [
      offerId,
      // Only several colours make the size alone ambiguous.
      colours.length > 1 ? `${name} ${colour.name} ${size}` : `${name} ${size}`,
    ]),
  );

// ---------- Offers ----------

type Slot = { category: BundleCategory; offerIds: string[] };
type Content = {
  /** Offers that Allegro does not know. They are not sold out: something is wrong with the proposal. */
  unknown: string[];
  /** The new model first. Only the offers that can be sent: active and with pairs. */
  slots: Slot[];
  offers: Map<string, AllegroOfferState>;
  /** Offer id → its products in the catalogue of Allegro. */
  products: Map<string, string[]>;
};

export async function readContent(
  { proposal, part }: Job,
  signal: AbortSignal,
): Promise<Content> {
  const all: Slot[] = [
    { category: proposal.model.category, offerIds: part.offerIds },
    ...proposal.slots,
  ];
  const wanted = [...new Set(all.flatMap((slot) => slot.offerIds))];
  const offers = await fetchOffersById(wanted, signal);
  const slots = all.map(({ category, offerIds }) => ({
    category,
    offerIds: offerIds.filter((id) => isAvailable(offers.get(id))),
  }));
  const sent = [...new Set(slots.flatMap((slot) => slot.offerIds))];
  const products = new Map(
    await mapWithConcurrency(
      sent,
      CONCURRENCY,
      async (id): Promise<[string, string[]]> => [
        id,
        await fetchOfferProductIds(id, signal),
      ],
    ),
  );
  return {
    unknown: wanted.filter((id) => !offers.has(id)),
    slots,
    offers,
    products,
  };
}

export const isAvailable = (offer: AllegroOfferState | undefined): boolean =>
  offer?.status === "ACTIVE" && offer.pairs > 0;

// ---------- Bundles ----------

export type BundlesOfPart = {
  /** Every bundle with an offer of this part, also one that is not displayed in it. */
  all: AllegroBundle[];
  /** Those displayed in at least one offer of this part, by id. An offer displays at most one. */
  displayed: Map<string, AllegroBundle>;
  /** A confirmed automatic bundle of this part no longer exists, whoever deleted it. */
  removed: boolean;
};

/** Reads the bundles of this part on Allegro and saves which confirmed ones are already gone. */
export async function readBundlesOfPart(
  job: Job,
  signal: AbortSignal,
): Promise<BundlesOfPart> {
  const { checkId, runId, proposal, part } = job;
  const ofPart = new Set(part.offerIds);
  const confirmed = confirmedOfPart(job);
  const waiting = confirmed.filter((bundle) => !bundle.deleted);

  const lists = await mapWithConcurrency(
    part.offerIds,
    CONCURRENCY,
    (offerId) => fetchBundles(signal, offerId),
  );
  const ids = new Set([
    ...lists.flat().map((bundle) => bundle.id),
    ...waiting.map((bundle) => bundle.id),
  ]);
  const read = async (id: string) => {
    const alreadyDeleted = proposal.automaticBundles.some(
      (bundle) => bundle.id === id && bundle.deleted,
    );
    let bundle = await fetchBundle(id, signal);
    for (
      let reads = 1;
      alreadyDeleted && bundle && reads < RELEASE_READS;
      reads++
    ) {
      await sleep(PAUSE_MS, undefined, { signal });
      bundle = await fetchBundle(id, signal);
    }
    return bundle;
  };
  const all = (await mapWithConcurrency([...ids], CONCURRENCY, read)).filter(
    (bundle) => bundle !== null,
  );

  const existing = new Set(all.map((bundle) => bundle.id));
  const gone = waiting.filter((bundle) => !existing.has(bundle.id));
  // The offers are saved before the first delete, so without them it was somebody else.
  const mark = part.sentOfferIds
    ? markAutomaticBundleDeleted
    : markAutomaticBundleGone;
  for (const { id } of gone) await mark(checkId, proposal.key, id, runId);

  return {
    all,
    displayed: new Map(
      all
        .filter((bundle) =>
          bundle.slots.some((slot) =>
            slot.offers.some(
              ({ id, entryPoint }) => entryPoint && ofPart.has(id),
            ),
          ),
        )
        .map((bundle) => [bundle.id, bundle]),
    ),
    removed: gone.length > 0 || confirmed.some((bundle) => bundle.deleted),
  };
}

/** The confirmed automatic bundles that were displayed in the offers of this part. */
const confirmedOfPart = ({ proposal, part }: Job): AutomaticBundle[] =>
  proposal.automaticBundles.filter((bundle) =>
    bundle.offerIds.some((id) => part.offerIds.includes(id)),
  );

/**
 * Whether publishing may delete this bundle: an automatic one that the person saw in the confirmation. The only place
 * that decides it.
 */
export const isConfirmed = (
  { proposal }: Job,
  { id, createdBy }: AllegroBundle,
): boolean =>
  createdBy === "ALLEGRO" &&
  proposal.automaticBundles.some(
    (bundle) => bundle.id === id && !bundle.deleted,
  );

/** One of ours from before the check can have the same offers as a sent one and not be displayed. */
export const isAfterCheck = (
  { checkedAt }: Job,
  { createdAt }: AllegroBundleSummary,
): boolean => Date.parse(createdAt) >= checkedAt - CLOCK_TOLERANCE_MS;

/** The bundle that an earlier attempt sent. */
export const isSentBundle = (job: Job, bundle: AllegroBundle): boolean => {
  const { part } = job;
  if (!part.sentOfferIds || bundle.createdBy !== "USER") return false;
  if (!isAfterCheck(job, bundle)) return false;
  const sent = new Set(part.sentOfferIds);
  const entry = bundle.slots
    .filter((slot) => slot.entryPoint)
    .flatMap((slot) => slot.offers);
  return entry.length === sent.size && entry.every(({ id }) => sent.has(id));
};

// ---------- Refusals ----------

/** Why this bundle cannot be published because of what is displayed in its offers, in Polish. Null: nothing. */
export function findBundleRefusal(
  job: Job,
  { displayed }: BundlesOfPart,
): string | null {
  const shown = [...displayed.values()];
  if (shown.some((bundle) => bundle.createdBy === "USER"))
    return "W ofertach tego modelu wyświetla się już Wasz zestaw. Przygotuj propozycje od nowa.";
  if (shown.some((bundle) => !isConfirmed(job, bundle)))
    return `W ofertach tego modelu wyświetla się automatyczny zestaw Allegro, którego nie było ${job.runId ? "podczas sprawdzenia" : "w potwierdzeniu"}. Przygotuj propozycje od nowa.`;
  return null;
}

/** Why this bundle cannot be published because of its offers, in Polish. Null: they are right. */
export function findOfferRefusal(
  job: Job,
  { unknown, slots, offers, products }: Content,
): string | null {
  const nameOf = (id: string) =>
    job.names.get(id) ?? offers.get(id)?.name ?? `oferta ${id}`;

  if (unknown.length > 0)
    return `Allegro nie zna ${unknown.length > 1 ? "ofert" : "oferty"} ${list(unknown.map(nameOf))}. Przygotuj propozycje od nowa.`;
  const [model, ...chosen] = slots;
  if (model.offerIds.length === 0)
    return `Wszystkie rozmiary „${job.proposal.model.name}” z tego zestawu są wyprzedane albo zakończone.`;
  const soldOut = chosen.filter((slot) => slot.offerIds.length === 0);
  if (soldOut.length > 0)
    return `${soldOut.length > 1 ? "Całe kategorie" : "Cała kategoria"} ${list(
      soldOut.map((slot) => slot.category.name),
    )} ${soldOut.length > 1 ? "są wyprzedane" : "jest wyprzedana"}.`;

  for (const { category, offerIds } of slots) {
    const categoryOf = (id: string) => offers.get(id)?.categoryId ?? null;
    const expected = offerIds.some(
      (id) => categoryOf(id) === category.allegroCategoryId,
    )
      ? category.allegroCategoryId
      : categoryOf(offerIds[0]);
    const other = offerIds.filter(
      (id) => categoryOf(id) === null || categoryOf(id) !== expected,
    );
    if (other.length > 0)
      return `${list(other.map(nameOf))}: w Allegro ${other.length > 1 ? "te oferty mają" : "ta oferta ma"} inną kategorię niż reszta w „${category.name}”. Popraw kategorię w Allegro.`;
    if (offerIds.length > MAX_OFFERS_IN_SLOT)
      return `W „${category.name}” jest ${offerIds.length} ofert, a w zestawie może być najwyżej ${MAX_OFFERS_IN_SLOT} z jednej kategorii.`;
  }

  // By the category of Allegro: two categories of the panel with the same one count as one.
  const categories = new Set(
    slots.map((slot) => offers.get(slot.offerIds[0])?.categoryId),
  );
  if (categories.size < MIN_CATEGORIES)
    return `Za mało kategorii w zestawie: ${categories.size} z ${MIN_CATEGORIES}.`;

  const sent = slots.flatMap((slot) => slot.offerIds);
  const repeated = sent.filter((id, index) => sent.indexOf(id) !== index);
  if (repeated.length > 0)
    return `${list([...new Set(repeated)].map(nameOf))}: oferta może być w zestawie tylko raz.`;

  const byProduct = new Map<string, string[]>();
  for (const id of sent)
    for (const product of new Set(products.get(id)))
      byProduct.set(product, [...(byProduct.get(product) ?? []), id]);
  const same = [...byProduct.values()].find((ids) => ids.length > 1);
  if (same)
    return `Oferty ${list(same.map(nameOf))} mają w Allegro ten sam produkt, a w zestawie może być tylko jedna.`;
  return null;
}

const MAX_NAMES = 3;

/** "„A” i „B”", "„A”, „B”, „C” i inne (razem 7)". */
export function list(names: string[]): string {
  const quoted = names.slice(0, MAX_NAMES).map((name) => `„${name}”`);
  return names.length > MAX_NAMES
    ? `${quoted.join(", ")} i inne (razem ${names.length})`
    : joinPolish(quoted);
}

const polishList = new Intl.ListFormat("pl", { type: "conjunction" });
export const joinPolish = (items: string[]): string => polishList.format(items);

// ---------- What is left on Allegro after a failure ----------

export const NOTHING_CHANGED = "Niczego nie zmieniliśmy.";

const UNKNOWN_CREATED = "Nie wiadomo, czy zestaw powstał.";
const NEW_UNCONFIRMED = "a nowego nie udało się potwierdzić";

/**
 * Whether the reason of a failed part leaves open that the bundle was created. The reasons of the engine itself ("Brak
 * odpowiedzi po 3 próbach.") have no sentence of `whatIsLeft`, so they leave it open too.
 */
export const saysUnconfirmed = (reason: string): boolean =>
  reason.includes(UNKNOWN_CREATED) ||
  reason.includes(NEW_UNCONFIRMED) ||
  !/zestaw|niczego nie zmieniliśmy/i.test(reason);

/** A change that Allegro did not answer. It may still be carried out after a read that does not show it. */
export type Unanswered =
  | { change: "delete"; bundleId: string }
  | { change: "create" };

/**
 * The last sentence of every failure. Null bundles: Allegro was not read in this attempt, so only what earlier attempts
 * saved is known. With an unanswered change the bundles were read after it, and can only confirm it.
 */
export function whatIsLeft(
  job: Job,
  bundles: BundlesOfPart | null,
  unanswered: Unanswered | null,
): string {
  const { proposal, part } = job;
  // Another part, or other sizes of the model, may have a bundle.
  const whole =
    proposal.parts.length === 1 && proposal.coveredOffers.length === 0;
  const model = whole ? "model" : "te oferty";
  const none = `Automatyczny zestaw Allegro jest już usunięty, więc ${model} nie ${whole ? "ma" : "mają"} teraz żadnego zestawu.`;

  const maybeNone = `${model} ${whole ? "może" : "mogą"} nie mieć teraz żadnego zestawu.`;
  const maybeCreated = `Automatyczny zestaw Allegro jest już usunięty, ${NEW_UNCONFIRMED}, więc ${maybeNone}`;
  const maybeDeleted = `Nie wiadomo, czy automatyczny zestaw Allegro jest już usunięty, więc ${maybeNone}`;

  if (bundles) {
    if (unanswered?.change === "create")
      return bundles.removed ? maybeCreated : UNKNOWN_CREATED;
    if (unanswered && bundles.displayed.has(unanswered.bundleId))
      return maybeDeleted;
    if (!bundles.removed) return NOTHING_CHANGED;
    return bundles.displayed.size > 0
      ? "Część automatycznych zestawów Allegro jest już usunięta."
      : none;
  }

  const confirmed = confirmedOfPart(job);
  const removed = confirmed.some((bundle) => bundle.deleted);
  // The offers are saved before the first change on Allegro.
  if (!part.sentOfferIds) return removed ? none : NOTHING_CHANGED;
  if (removed) return maybeCreated;
  return confirmed.length > 0 ? maybeDeleted : UNKNOWN_CREATED;
}

/** The limit of F9 (`sanitizeReason`), which would cut the end: the sentence that matters most. */
const MAX_REASON_LENGTH = 300;

/** A whole reason: `detail` is shortened when needed, the last sentence never. */
export function reasonWith(detail: string, last: string): string {
  const clean = sanitizeReason(detail);
  const sentence = /[.!?…]$/.test(clean) ? clean : `${clean}.`;
  const room = MAX_REASON_LENGTH - last.length - 1;
  const fitting =
    sentence.length > room
      ? `${sentence.slice(0, room - 1).trimEnd()}…`
      : sentence;
  return `${fitting} ${last}`;
}
