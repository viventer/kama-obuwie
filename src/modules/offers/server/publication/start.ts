import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import {
  getSizingTable,
  requireProduct,
} from "@/modules/catalog/server/queries";
import {
  findMissingSaleTerm,
  type SavedWithWarnings,
} from "@/modules/offers/action-schemas";
import { DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME } from "@/modules/offers/constants";
import type { OfferWithId } from "@/modules/offers/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getActiveItems,
  getFailedActions,
  personOf,
  resolveReplacedAction,
  startBackgroundAction,
} from "@/server/background-actions/service";
import type { ActionSummary, NewItem } from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
import { getResponsibleProducers } from "../allegro/responsibleProducers";
import {
  gmcKey,
  onlyColors,
  PUBLICATION_TYPE,
  pickColorOffers,
  publishModel,
  readModelOffers,
  sizeKey,
} from "./model";
import { modelPublication } from "./operation";
import { requireNoProblems } from "./prepare";

/** The check of the producer only adds a warning, so it does not hold the click for long. */
const PRODUCERS_LIMIT_MS = 10_000;

/**
 * Starts the background action `offers.publish` for the offers saved by `prepareModelOffers`. It reads the product, the
 * offers and the sizing table fresh, and refuses with `AppError` when `findPublicationProblems` finds anything (K33),
 * so before the first Allegro offer. The same call is also "resume the publication".
 *
 * Items are only what is missing: the Allegro offer of a size in stock without a saved id, and the Merchant Center
 * entry of a color that has it on and was not added yet. A size whose item in another action still runs or waits for a
 * check is missing too, also when its stock is 0 by now: its offer may be on sale. The engine then refuses the new
 * action with the name of that size. An entry of Merchant Center that another action still works on stays there: it
 * waits up to 6 minutes for the model and must not stop a corrected publication.
 *
 * With every size published the product goes to the shop here: the attempt that saved the last id may have ended
 * before that write. When nothing is missing at all there is no new action.
 *
 * `actionId` is made by the browser once per opened form, so a double click starts one action. The id of an action that
 * ended without publishing everything is refused, because nothing would start. Earlier failed actions
 * of the model are marked as resolved only after the new one exists. One with a warning or a check stays: the new
 * action does not settle them.
 *
 * `colors` (variant names): a publication of only these colors, new ones of a model that is in the shop.
 *
 * `resultHref`: the page that shows the result, where the end-of-action message leads.
 *
 * `warnings`: Polish sentences that do not stop it, e.g. a responsible producer replaced by the default one.
 */
export async function startModelPublication(
  actor: Actor,
  input: {
    actionId: string;
    productId: string;
    draftId?: string;
    colors?: string[];
    resultHref?: string;
  },
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const { actionId, productId, draftId } = input;
  const product = onlyColors(
    await requireProduct(actor, productId),
    input.colors,
  );
  const sizingTable = product.sizingTableId
    ? await getSizingTable(actor, product.sizingTableId)
    : null;
  const colors = (product.colorVariants ?? []).map(getColorVariantName);
  const offers = pickColorOffers(product, await readModelOffers(productId));
  for (const name of colors) {
    if (offers.get(name)?.SKU) continue;
    throw new AppError(
      "CONFLICT",
      `Oferta koloru ${name} nie jest zapisana. Wystaw model jeszcze raz z jego wersji roboczej.`,
    );
  }
  const all = [...offers];
  requireNoProblems({
    product,
    sizingTable,
    availability: Object.fromEntries(
      all.map(([name, offer]) => [name, offer.availability]),
    ),
    title: Object.fromEntries(all.map(([name, offer]) => [name, offer.title])),
    saleTerms: (all.find(([, offer]) => findMissingSaleTerm(offer)) ??
      all[0])[1],
  });

  const active = await getActiveItems(PUBLICATION_TYPE);
  const sizes = (sizingTable?.insoleLengths ?? []).map(({ size }) => size);
  const sizeItems = all.flatMap(([name, offer]) =>
    sizes
      .filter((size) => isSizeMissing(offer, size, active))
      .map((size) => ({
        ...describeItem(name, offer),
        key: sizeKey(offer.id, size),
        name: `${name}, rozmiar ${size}`,
      })),
  );
  // After the sizes: an entry waits for the first Allegro offer.
  const gmcItems = all
    .filter(([, offer]) => {
      const holder = active[gmcKey(offer.id)];
      return (
        offer.merchantCenterData &&
        !offer.isAddedToMerchantCenter &&
        (!holder || holder === actionId)
      );
    })
    .map(([name, offer]) => ({
      ...describeItem(name, offer),
      key: gmcKey(offer.id),
      name: `${name}, Merchant Center`,
    }));

  if (sizeItems.length === 0)
    await publishModel({ productId, colors: input.colors });
  const items: NewItem[] = [...sizeItems, ...gmcItems];
  if (items.length > 0) {
    const action = await startBackgroundAction(actor, modelPublication, {
      id: actionId,
      title: `Wystawianie: ${`${product.brand ?? ""} ${product.manufacturerCode}`.trim()}`,
      items,
      groups: colors,
      href: input.resultHref,
      settings: {
        productId,
        ...(draftId ? { draftId } : {}),
        ...(input.colors ? { colors: input.colors } : {}),
      },
    });
    refuseEndedAction(action);
  }
  // The publication has started: a failure here only leaves an old entry on the list.
  await resolveEarlierActions(actor, input).catch((error) =>
    logError("offers.resolveReplacedAction", error, productId),
  );

  const producer = product.responsibleProducer?.AL1?.trim();
  return {
    warnings:
      sizeItems.length > 0 && producer ? await checkProducer(producer) : [],
  };
}

/** The same `actionId` cannot start again. One that runs or published everything is a repeated click, not a mistake. */
export function refuseEndedAction({ state }: ActionSummary): void {
  if (state === "running" || state === "succeeded") return;
  throw new AppError(
    "CONFLICT",
    "To wystawianie już się zakończyło i nie ruszy drugi raz. Sprawdź jego wynik w zakładce „Akcje w tle” albo otwórz wersję roboczą od nowa.",
  );
}

const describeItem = (name: string, offer: OfferWithId) => ({
  // Searching for the SKU on Allegro finds the offers of the color.
  description: `SKU ${offer.SKU}`,
  group: name,
  href: `/admin-panel/offers/${offer.id}`,
});

const isSizeMissing = (
  offer: OfferWithId,
  size: string,
  active: Record<string, string>,
): boolean =>
  sizeKey(offer.id, size) in active ||
  (!offer.allegroOffersIds?.AL1?.[size] &&
    Number(offer.availability[size]?.value) > 0);

async function resolveEarlierActions(
  actor: Actor,
  {
    actionId,
    productId,
    draftId,
  }: { actionId: string; productId: string; draftId?: string },
): Promise<void> {
  const by = await personOf(actor);
  for (const { id, counts, settings } of await getFailedActions(
    PUBLICATION_TYPE,
  )) {
    const parsed = modelPublication.settings.safeParse(settings);
    if (id === actionId || parsed.data?.productId !== productId) continue;
    // Two drafts can add a color to one model, each with a publication of its own.
    if (parsed.data.draftId !== draftId) continue;
    if (counts.warning + counts.needs_check > 0) continue;
    await resolveReplacedAction(id, by);
  }
}

/** Allegro refuses a producer that is not on the account, so the offers get the default one (P7). */
async function checkProducer(name: string): Promise<string[]> {
  try {
    const producers = await getResponsibleProducers(
      AbortSignal.timeout(PRODUCERS_LIMIT_MS),
    );
    if (producers.some((producer) => producer.name === name)) return [];
    return [
      `Producenta odpowiedzialnego „${name}” nie ma na koncie Allegro, więc oferty dostaną domyślnego: ${DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME}.`,
    ];
  } catch (error) {
    logError("offers.checkProducer", error);
    return [
      `Nie udało się sprawdzić, czy producent odpowiedzialny „${name}” jest na koncie Allegro. Jeśli go tam nie ma, oferty dostaną domyślnego: ${DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME}.`,
    ];
  }
}
