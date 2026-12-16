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

/**
 * The order of the offers in a discount (spec §4.4): rounds with one offer of every model. The colours of a model take
 * turns in the following rounds, and a colour starts with the size that has the largest stock. The same offers give the
 * same order, however they come: models and colours go by their first offer, ties by the offer id.
 */
export function orderOffers(offers: readonly OrderedOffer[]): string[] {
  const models = new Map<string, Map<string, OrderedOffer[]>>();
  for (const offer of [...offers].sort(byStock)) {
    const { model, colour } = modelOf(offer);
    const colours = models.get(model) ?? new Map<string, OrderedOffer[]>();
    models.set(model, colours);
    colours.set(colour, [...(colours.get(colour) ?? []), offer]);
  }
  return takeTurns(
    [...models.values()].map((colours) => takeTurns([...colours.values()])),
  ).map(({ id }) => id);
}

const byStock = (a: OrderedOffer, b: OrderedOffer): number =>
  b.pairs - a.pairs || (a.id < b.id ? -1 : 1);

/** The last word of the signature is the colour, the rest is the model. An offer without both is its own model. */
function modelOf({ id, externalId }: OrderedOffer): {
  model: string;
  colour: string;
} {
  const { signature } = parseExternalId(cleanOldExternalId(externalId));
  const words = normalizeSignature(signature).split(" ");
  const colour = words.pop() ?? "";
  return words.length > 0
    ? { model: words.join(" "), colour }
    : { model: `offer:${id}`, colour: "" };
}

/** The first of every list, then the second of every list, and so on. */
function takeTurns<T>(lists: T[][]): T[] {
  const rounds = Math.max(0, ...lists.map(({ length }) => length));
  return Array.from({ length: rounds }, (_, round) =>
    lists.flatMap((list) => list.slice(round, round + 1)),
  ).flat();
}
