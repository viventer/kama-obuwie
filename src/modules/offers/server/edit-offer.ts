import "server-only";

import { publicEnv } from "@/lib/public-env";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { getDocumentFromAdminDB } from "@/server/firestore";
import type {
  ChangePrices,
  ConnectOffers,
  EditOffer,
  RetrySizeOffer,
  SavedWithWarnings,
  SetAvailability,
} from "../action-schemas";
import { validateAvailability } from "../availability";
import type { Offer, OfferWithId } from "../schemas";
import { patchAllegroOffer } from "./allegro/offers";
import { buildSaleTerms } from "./allegro/saleTerms";
import { type FailedSize, updateSizeOffers } from "./allegro/sizeOffers";
import { getStockPatch } from "./availability";
import { reportFailure } from "./failure";
import { syncGmcAvailability } from "./gmc/sync";
import { hasAllegroOffers, publishModel } from "./publication/model";
import { requireOffer } from "./queries";
import { patchOffer, patchStock, saveConnections } from "./store";

// Each operation saves our offer first. Google and Allegro come after it, and their failures are warnings. They get the
// offer read again after the save: a background publication may have saved an Allegro id since the first read. One saved
// later is not missed either, because `connectSizeOffer` then sends the current stock and price itself.

export async function editOffer(
  actor: Actor,
  { offerId, ...values }: EditOffer,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const before = await requireOffer(offerId);
  const terms = buildSaleTerms(values);

  await patchOffer(offerId, {
    ...values,
    sellingPrices: keepAL2(values.sellingPrices, before.sellingPrices),
    shippingRates: keepAL2(values.shippingRates, before.shippingRates),
    returnPolicy: keepAL2(values.returnPolicy, before.returnPolicy),
    warranty: keepAL2(values.warranty, before.warranty),
    impliedWarranty: keepAL2(values.impliedWarranty, before.impliedWarranty),
  });
  const offer = await requireOffer(offerId);

  const warnings =
    publicEnv.nodeEnv === "production" ? await updateGmc(offer) : [];
  const failed = await updateSizeOffers(offer, (size) => ({
    ...terms,
    name: size === "null" ? values.title : `${values.title} ${size}`.trim(),
  }));
  await publishAfterFirstOffer(before);
  return { warnings: [...warnings, ...failed.map(describeFailedSize)] };
}

/** Changes the given sizes and leaves the others as they are, here and on Allegro. */
export async function setAvailability(
  actor: Actor,
  { offerId, availability }: SetAvailability,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const invalid = validateAvailability(availability);
  if (invalid) throw new AppError("INVALID", invalid.message);

  const before = await requireOffer(offerId);
  await patchStock(offerId, availability);
  const offer = await requireOffer(offerId);

  const warnings = await updateGmc(offer);
  const given = Object.fromEntries(
    Object.keys(availability).map((size) => [size, offer.availability[size]]),
  );
  const failed = await updateSizeOffers(
    { ...offer, availability: given },
    (size) => getStockPatch(Number(given[size].value) || 0),
  );
  await publishAfterFirstOffer(before);
  return { warnings: [...warnings, ...failed.map(describeFailedSize)] };
}

/**
 * "Ponów" on the offer list: the missing Allegro offer of one size in stock, made the same way as after a change of the
 * stock. A size that has an offer by now is left as it is.
 */
export async function retrySizeOffer(
  actor: Actor,
  { offerId, size }: RetrySizeOffer,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const before = await requireOffer(offerId);
  if (before.allegroOffersIds?.AL1?.[size]) return { warnings: [] };
  if (!(Number(before.availability[size]?.value) > 0)) {
    throw new AppError(
      "CONFLICT",
      `Rozmiar ${size} nie ma teraz stanu, więc nie dostaje oferty. Odśwież stronę.`,
    );
  }
  await refuseLeftoverOffer(before);
  const failed = await updateSizeOffers(
    { ...before, availability: { [size]: before.availability[size] } },
    () => ({}),
  );
  await publishAfterFirstOffer(before);
  return { warnings: failed.map(describeFailedSize) };
}

/**
 * Old failed tries left several documents of one color. An offer created from one that the shop does not use would be a
 * second offer of that color on sale.
 */
async function refuseLeftoverOffer(offer: OfferWithId): Promise<void> {
  const { id, productId, colorVariantName } = offer;
  if (!productId || !colorVariantName) return;
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  const shopOfferId = product?.offersIds?.[colorVariantName];
  if (shopOfferId && shopOfferId !== id) {
    throw new AppError(
      "CONFLICT",
      "Sklep używa innej oferty tego koloru, więc z tej nie tworzymy nowej.",
    );
  }
}

/** Google does not get the new price: its products keep the price from the day they were added. */
export async function changePrices(
  actor: Actor,
  { offerId, DTC, AL1, POS, sizePrices }: ChangePrices,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const before = await requireOffer(offerId);

  const allegroIndividualPrices: Offer["allegroIndividualPrices"] = {};
  for (const [size, { value }] of Object.entries(sizePrices)) {
    if (value !== undefined) allegroIndividualPrices[size] = { value };
  }
  await patchOffer(offerId, {
    sellingPrices: { ...before.sellingPrices, DTC, AL1, POS },
    allegroIndividualPrices,
  });
  const offer = await requireOffer(offerId);

  const warnings = await Promise.all(
    Object.keys(offer.availability).map(async (size) => {
      // A size without an offer has nothing to update: the saved price is used when its offer is created.
      const allegroId = offer.allegroOffersIds?.AL1?.[size];
      if (!allegroId) return;
      const amount = sizePrices[size]?.value;
      if (!amount) return `Cena dla rozmiaru ${size} jest wymagana.`;
      try {
        await patchAllegroOffer(allegroId, {
          sellingMode: { price: { amount, currency: "PLN" } },
        });
      } catch (error) {
        const reason = reportFailure("offers.changePrice", error, offerId);
        return `Błąd podczas aktualizacji ceny dla rozmiaru ${size}: ${reason}`;
      }
    }),
  );
  return { warnings: warnings.filter((warning) => warning !== undefined) };
}

/** Connected offers are variants of one model. Every one of them lists all the others. */
export async function connectOffers(
  actor: Actor,
  { offerId, otherOfferId }: ConnectOffers,
): Promise<void> {
  authorize(actor, "panel.access");
  const { connectedOffers = [] } = await requireOffer(offerId);
  await requireOffer(otherOfferId);
  await saveConnections(
    listOthers(new Set([...connectedOffers, offerId, otherOfferId])),
  );
}

export async function disconnectOffer(
  actor: Actor,
  { offerId, otherOfferId }: ConnectOffers,
): Promise<void> {
  authorize(actor, "panel.access");
  const { connectedOffers = [] } = await requireOffer(offerId);
  const remaining = new Set([...connectedOffers, offerId]);
  remaining.delete(otherOfferId);
  await saveConnections(listOthers(remaining).set(otherOfferId, []));
}

function listOthers(group: Set<string>): Map<string, string[]> {
  return new Map(
    [...group].map((id) => [id, [...group].filter((other) => other !== id)]),
  );
}

/**
 * This edit may have created the first Allegro offer of something that is not in the shop yet. `before` is the offer
 * from before the edit.
 *
 * A model that waits for its publication ("Popraw" of a failed one leads here) goes to the shop. A product at an
 * earlier stage is not finished and stays out. The creation links an old offer without a product to one found by its
 * code, and that product was never sent to publication, so it stays out later too: the offer had Allegro offers before.
 *
 * A new color of a model that is in the shop joins it. Here the earlier offers do not matter, because an edit may have
 * ended right after the first one. A color that already has an offer in the shop is left alone.
 */
async function publishAfterFirstOffer(before: OfferWithId): Promise<void> {
  const { id, productId } = before;
  if (!productId) return;
  const offer = await requireOffer(id);
  if (!hasAllegroOffers(offer)) return;
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  if (product?.creationStage === "postOffer") {
    if (!hasAllegroOffers(before)) await publishModel({ productId }, id);
    return;
  }
  const { colorVariantName: name, legacyProductId } = offer;
  if (product?.creationStage !== "done" || !name || legacyProductId) return;
  if (!product.offersIds?.[name])
    await publishModel({ productId, colors: [name] }, id);
}

async function updateGmc(offer: OfferWithId): Promise<string[]> {
  if (!offer.isAddedToMerchantCenter || !offer.SKU) return [];
  try {
    await syncGmcAvailability(offer.SKU, offer.availability);
    return [];
  } catch (error) {
    const reason = reportFailure("offers.updateGmc", error, offer.id);
    return [`Nie zaktualizowano oferty w Merchant Center: ${reason}`];
  }
}

function describeFailedSize({ size, reason }: FailedSize): string {
  return `Rozmiar ${size} (Allegro): ${reason}`;
}

/** The AL2 account is closed. The form does not edit its old values, so they are put back. */
function keepAL2<T extends object>(
  next: T | undefined,
  saved: T | undefined,
): T {
  const AL2 = saved && "AL2" in saved ? { AL2: saved.AL2 } : {};
  return { ...next, ...AL2 } as T;
}
