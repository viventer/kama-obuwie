import "server-only";

import { publicEnv } from "@/lib/public-env";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type {
  ChangePrices,
  ConnectOffers,
  EditOffer,
  SavedWithWarnings,
  SetAvailability,
} from "../action-schemas";
import { convertOfferPartialToAllegroOfferPartial } from "../allegroOffers";
import { validateAvailability } from "../availability";
import type { Offer, OfferWithId } from "../schemas";
import { patchAllegroOffer } from "./allegro/offers";
import { type FailedSize, updateSizeOffers } from "./allegro/sizeOffers";
import { getStockPatch } from "./availability";
import { reportFailure } from "./failure";
import { syncGmcAvailability } from "./gmc/sync";
import { readOffer } from "./queries";
import { patchOffer, saveConnections } from "./store";

// Each operation saves our offer first. Google and Allegro come after it, and their failures are warnings.

export async function editOffer(
  actor: Actor,
  { offerId, ...values }: EditOffer,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const offer = await requireOffer(offerId);
  const allegroPatch = convertOfferPartialToAllegroOfferPartial(values, "AL1");

  await patchOffer(offerId, {
    ...values,
    sellingPrices: keepAL2(values.sellingPrices, offer.sellingPrices),
    shippingRates: keepAL2(values.shippingRates, offer.shippingRates),
    returnPolicy: keepAL2(values.returnPolicy, offer.returnPolicy),
    warranty: keepAL2(values.warranty, offer.warranty),
    impliedWarranty: keepAL2(values.impliedWarranty, offer.impliedWarranty),
  });

  const warnings =
    publicEnv.nodeEnv === "production" ? await updateGmc(offer) : [];
  const failed = await updateSizeOffers(offer, (size) => ({
    ...allegroPatch,
    name: size === "null" ? values.title : `${values.title} ${size}`.trim(),
  }));
  return { warnings: [...warnings, ...failed.map(describeFailedSize)] };
}

export async function setAvailability(
  actor: Actor,
  { offerId, availability }: SetAvailability,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const invalid = validateAvailability(availability, "edit");
  if (invalid) throw new AppError("INVALID", invalid.message);

  const offer = { ...(await requireOffer(offerId)), availability };
  await patchOffer(offerId, { availability });

  const warnings = await updateGmc(offer);
  const failed = await updateSizeOffers(offer, (size) =>
    getStockPatch(Number(availability[size].value) || 0),
  );
  return { warnings: [...warnings, ...failed.map(describeFailedSize)] };
}

/** Google does not get the new price: its products keep the price from the day they were added. */
export async function changePrices(
  actor: Actor,
  { offerId, DTC, AL1, POS, sizePrices }: ChangePrices,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const offer = await requireOffer(offerId);

  const allegroIndividualPrices: Offer["allegroIndividualPrices"] = {};
  for (const [size, { value }] of Object.entries(sizePrices)) {
    if (value !== undefined) allegroIndividualPrices[size] = { value };
  }
  await patchOffer(offerId, {
    sellingPrices: { ...offer.sellingPrices, DTC, AL1, POS },
    allegroIndividualPrices,
  });

  const warnings = await Promise.all(
    Object.keys(offer.availability).map(async (size) => {
      const amount = sizePrices[size]?.value;
      if (!amount) return `Cena dla rozmiaru ${size} jest wymagana.`;
      const allegroId = offer.allegroOffersIds?.AL1?.[size];
      if (!allegroId) {
        return `Brak oferty na AL1 dla rozmiaru ${size}. Nie można zaktualizować ceny.`;
      }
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

async function requireOffer(id: string): Promise<OfferWithId> {
  const offer = await readOffer(id);
  if (!offer) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
  return offer;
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
