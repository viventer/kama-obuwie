import {
  cleanOldExternalId,
  parseExternalId,
} from "@/modules/offers/externalId";
import { normalizeSignature } from "@/modules/offers/signature";

export type OrderedOffer = {
  id: string;
  externalId: string | null;
  /** The stock. */
  pairs: number;
};

/** A model with fewer sizes in stock goes after every round of the models that have at least this many. */
const MIN_SIZES = 3;

type Group = { offers: OrderedOffer[]; sizes: Set<string>; pairs: number };

/**
 * The order of the offers in a discount (spec §4.4): rounds with one offer of every model, the model with the most sizes
 * in stock first. Models with fewer than three sizes come after all rounds of the others. The colours of a model take
 * turns in the following rounds, the colour with the most sizes first, and a colour starts with the size that has the
 * largest stock. Ties go by the total stock, then by the offer id, so the same offers give the same order.
 */
export function orderOffers(offers: readonly OrderedOffer[]): string[] {
  const models = new Map<
    string,
    { group: Group; colours: Map<string, Group> }
  >();
  for (const offer of [...offers].sort(byStock)) {
    const { model, colour, size } = partsOf(offer);
    const entry = models.get(model) ?? {
      group: newGroup(),
      colours: new Map<string, Group>(),
    };
    models.set(model, entry);
    const colourGroup = entry.colours.get(colour) ?? newGroup();
    entry.colours.set(colour, colourGroup);
    add(entry.group, offer, size);
    add(colourGroup, offer, size);
  }

  const ranked = [...models.values()]
    .sort((a, b) => byAvailability(a.group, b.group))
    .map(({ group, colours }) => ({
      sizes: group.sizes.size,
      offers: takeTurns(
        [...colours.values()]
          .sort(byAvailability)
          .map((colour) => colour.offers),
      ),
    }));
  const turns = (list: typeof ranked) =>
    takeTurns(list.map((model) => model.offers));
  return [
    ...turns(ranked.filter(({ sizes }) => sizes >= MIN_SIZES)),
    ...turns(ranked.filter(({ sizes }) => sizes < MIN_SIZES)),
  ].map(({ id }) => id);
}

const newGroup = (): Group => ({ offers: [], sizes: new Set(), pairs: 0 });

function add(group: Group, offer: OrderedOffer, size: string): void {
  group.offers.push(offer);
  group.pairs += offer.pairs;
  if (offer.pairs > 0) group.sizes.add(size);
}

const byStock = (a: OrderedOffer, b: OrderedOffer): number =>
  b.pairs - a.pairs || (a.id < b.id ? -1 : 1);

/** Offers are sorted by stock, so the first offer of a group has its lowest id among equals: a stable last tie. */
const byAvailability = (a: Group, b: Group): number =>
  b.sizes.size - a.sizes.size ||
  b.pairs - a.pairs ||
  byStock(a.offers[0], b.offers[0]);

/**
 * The last word of the signature is the colour, the rest is the model. An offer without both is its own model. A size
 * is the size number, so the same size in two colours counts once; an offer without a readable size is its own size.
 */
function partsOf({ id, externalId }: OrderedOffer): {
  model: string;
  colour: string;
  size: string;
} {
  const size =
    parseExternalId(externalId ?? "").size ??
    externalId?.match(/(?:AL[12])?r(\d+(?:-\d+)?)\s*$/)?.[1] ??
    `offer:${id}`;
  const { signature } = parseExternalId(cleanOldExternalId(externalId));
  const words = normalizeSignature(signature).split(" ");
  const colour = words.pop() ?? "";
  return words.length > 0
    ? { model: words.join(" "), colour, size }
    : { model: `offer:${id}`, colour: "", size };
}

/** The first of every list, then the second of every list, and so on. */
function takeTurns<T>(lists: T[][]): T[] {
  const rounds = Math.max(0, ...lists.map(({ length }) => length));
  return Array.from({ length: rounds }, (_, round) =>
    lists.flatMap((list) => list.slice(round, round + 1)),
  ).flat();
}
