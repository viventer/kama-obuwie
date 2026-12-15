import "server-only";

import { randomUUID } from "node:crypto";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { AllegroError } from "@/integrations/allegro/client";
import {
  getColorVariantName,
  getVariant,
  getVariantImages,
} from "@/modules/catalog/colorVariants";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type {
  CategoryWithId,
  ProductWithId,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import { getProductParametersNames } from "@/modules/catalog/server/queries";
import { buildExternalId } from "@/modules/offers/externalId";
import type { AllegroOffer, OfferWithId } from "@/modules/offers/schemas";
import { buildSignature, parseSignature } from "@/modules/offers/signature";
import { RetryableError } from "@/server/background-actions/errors";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import { getStockPatch } from "../availability";
import { reportFailure } from "../failure";
import { requireOffer } from "../queries";
import { patchOffer } from "../store";
import { acquireCreateLock, releaseCreateLock } from "./createLock";
import { buildLegacyOffer } from "./legacyOffer";
import {
  type AllegroOfferPatch,
  createAllegroOffer,
  findAllegroOfferByExternalId,
  patchAllegroOffer,
} from "./offers";
import { findInsoleLength } from "./productContent";
import { buildProductOffer } from "./productOffer";
import { getResponsibleProducers } from "./responsibleProducers";
import { SALE_TERMS } from "./saleTerms";

export type FailedSize = { size: string; reason: string };

/**
 * Sends the patch of every size to Allegro, all sizes in parallel. A size that has no Allegro offer, or one that
 * Allegro no longer has, gets it from `createMissingSizeOffer` (none for a stock of 0), which also sends the current
 * stock and price from our database. So after it the stock and the price of the request are not sent: they may be
 * older, e.g. a sale during the creation. A size whose offer is being created elsewhere is a failed size with that
 * reason, and our data is saved by then. One failed size does not stop the others.
 */
export async function updateSizeOffers(
  offer: OfferWithId,
  getPatch: (size: string) => AllegroOfferPatch,
): Promise<FailedSize[]> {
  const ids = offer.allegroOffersIds?.AL1 ?? {};

  const results = await Promise.all(
    Object.keys(offer.availability).map(async (size) => {
      const patch = getPatch(size);
      try {
        if (ids[size]) {
          try {
            return await patchAllegroOffer(ids[size], patch);
          } catch (error) {
            const isGone =
              error instanceof AllegroError && error.status === 404;
            if (!isGone) throw error;
            await forgetAllegroId(offer.id, size, ids[size]);
          }
        }
        const { allegroId, warning } = await createMissingSizeOffer(
          offer.id,
          size,
          {
            signal: AbortSignal.timeout(CREATE_LIMIT_MS),
            lockOwner: randomUUID(),
          },
        );
        // A connected offer is older than the request and has to get the rest of it, e.g. the title. A new one has it
        // already, and sending it again changes nothing.
        const rest = withoutStockAndPrice(patch);
        if (allegroId && Object.keys(rest).length > 0) {
          await patchAllegroOffer(allegroId, rest);
        }
        if (warning) return { size, reason: warning };
      } catch (error) {
        const reason = reportFailure("offers.updateSize", error, offer.id);
        return { size, reason };
      }
    }),
  );
  return results.filter((result) => result !== undefined);
}

/** The stock, the status and the price are the ones that `connectSizeOffer` sends from our database. */
function withoutStockAndPrice({
  stock,
  publication,
  sellingMode,
  ...rest
}: AllegroOfferPatch): AllegroOfferPatch {
  return rest;
}

/** An attempt gets 4 minutes, less than the life of the lock. Background items get the same from their signal. */
const CREATE_LIMIT_MS = 4 * 60_000;

/**
 * The only place that creates the Allegro offer of one size: for a publication, its retries and a raised stock. Calling
 * it again is safe, it never creates a second offer. No access check: the calling service authorizes.
 *
 * `lockOwner` is the same for every attempt of one background item (`{actionId}:{item key}`) and random elsewhere.
 * `signal` has to abort within 4 minutes: then no request leaves after the lock is gone.
 *
 * An offer that Allegro already has gets connected, also when our stock is 0 by now: an attempt cut off before may have
 * left it on sale. A new one is created only for a stock above 0.
 *
 * Returns the id of the offer, or null for a size without stock. `warning` (in Polish): the offer is connected, but
 * Allegro did not take its current stock and price. Another call sends them again.
 *
 * Throws:
 * - `RetryableError`: surely nothing was created. Another owner is creating this offer, or a read failed,
 * - `AppError` other than "EXTERNAL": our data is wrong and nothing was created,
 * - `AllegroError` with a 4xx: Allegro refused the new offer,
 * - anything else: the outcome is unknown. The lock stays until it expires, only the same owner can come back.
 */
export async function createMissingSizeOffer(
  offerId: string,
  size: string,
  { signal, lockOwner }: { signal: AbortSignal; lockOwner: string },
): Promise<{ allegroId: string | null; warning?: string }> {
  const lock = await beforeCreating(offerId, () =>
    acquireCreateLock(offerId, size, lockOwner),
  );
  if (lock === "busy") {
    throw new RetryableError("Oferta tego rozmiaru właśnie powstaje.");
  }
  const release = () =>
    releaseCreateLock(offerId, size, lockOwner).catch((error) =>
      logError("offers.releaseCreateLock", error, offerId),
    );

  let allegroId: string | null;
  let newOffer: AllegroOffer | null = null;
  try {
    [allegroId, newOffer] = await beforeCreating(offerId, async () => {
      // Always: an interrupted attempt of anyone may have left an offer without a saved id.
      const existingId = await findSizeOffer(offerId, size, signal);
      return existingId
        ? [existingId, null]
        : [null, await buildNewOffer(offerId, size, signal)];
    });
  } catch (error) {
    // After an earlier attempt with an unknown outcome nobody knows yet whether the offer exists.
    if (lock === "new") await release();
    throw error;
  }
  if (newOffer) {
    try {
      allegroId = await createAllegroOffer(newOffer, signal);
    } catch (error) {
      // Also after an earlier attempt with an unknown outcome: the search above found nothing, and a background item
      // gets here only after its `verify` (two searches 30 s apart) or after a person said that nothing was created.
      if (isRefusal(error)) await release();
      throw error;
    }
  }
  if (!allegroId) {
    await release();
    return { allegroId: null };
  }

  const result = await connectSizeOffer(offerId, size, allegroId, {
    signal,
    ...(newOffer
      ? {
          sent: {
            available: newOffer.stock.available,
            price: newOffer.sellingMode.price.amount,
          },
        }
      : {}),
  });
  await release();
  return { allegroId, ...result };
}

/**
 * The Allegro offer of a size: the saved id, or else the offer found by its `external.id`. Null when there is none, and
 * also right after a request without an answer, see `findAllegroOfferByExternalId`.
 */
export async function findSizeOffer(
  offerId: string,
  size: string,
  signal: AbortSignal,
): Promise<string | null> {
  const offer = await requireOffer(offerId);
  const savedId = offer.allegroOffersIds?.AL1?.[size];
  if (savedId) return savedId;
  const externalId = await readExternalId(offer, size);
  return externalId ? findAllegroOfferByExternalId(externalId, signal) : null;
}

/**
 * The only place that connects an Allegro offer with a size: saves its id, then sends the stock and the price of the
 * size that Allegro does not have yet. Safe to repeat. No access check: the calling service authorizes.
 *
 * `sent` is what a just created offer was created with. Without it both are sent: nobody knows what an offer found on
 * Allegro, or one whose connecting was cut off, has.
 *
 * `warning` (in Polish): Allegro did not take the stock and the price. Throws when the id was not saved or `signal`
 * aborted: the offer exists, but the outcome is unknown and it has to be connected again.
 */
export async function connectSizeOffer(
  offerId: string,
  size: string,
  allegroId: string,
  { signal, sent = {} }: { signal: AbortSignal; sent?: Partial<SizeState> },
): Promise<{ warning?: string }> {
  try {
    await adminDB
      .collection("offers")
      .doc(offerId)
      .update(new FieldPath("allegroOffersIds", "AL1", size), allegroId);
  } catch (error) {
    // Not a refusal: the next attempt finds the offer by its `external.id`.
    logError("offers.saveAllegroId", error, `${offerId} ${size} ${allegroId}`);
    throw new Error("The id of an Allegro offer was not saved");
  }

  // A sale or a new price before the id was saved did not reach Allegro. After it they send the change themselves, so
  // both are read again after each request.
  try {
    for (let known = sent, tries = 0; tries < 3; tries++) {
      const current = readSizeState(await requireOffer(offerId), size);
      const patch: AllegroOfferPatch = {
        ...(current.available === known.available
          ? {}
          : getStockPatch(current.available)),
        ...(!current.price || current.price === known.price
          ? {}
          : {
              sellingMode: {
                price: { amount: current.price, currency: "PLN" },
              },
            }),
      };
      if (Object.keys(patch).length === 0) break;
      await patchAllegroOffer(allegroId, patch, signal);
      known = current;
    }
    return {};
  } catch (error) {
    if (signal.aborted) throw error;
    const reason = reportFailure("offers.connectSizeOffer", error, offerId);
    return {
      warning: `Oferta powstała, ale jej stan i cena na Allegro mogą być nieaktualne: ${reason}`,
    };
  }
}

type SizeState = { available: number; price: string | undefined };

/** The stock and the Allegro price of a size: its own price, or else the one of the whole offer. */
const readSizeState = (offer: OfferWithId, size: string): SizeState => ({
  available: Number(offer.availability[size]?.value) || 0,
  price:
    offer.allegroIndividualPrices?.[size]?.value || offer.sellingPrices?.AL1,
});

/** The request for a new offer, or null for a size without stock. */
async function buildNewOffer(
  offerId: string,
  size: string,
  signal: AbortSignal,
): Promise<AllegroOffer | null> {
  const offer = await requireOffer(offerId);
  if (!offer.availability[size]) {
    refuse(`Rozmiar ${size} nie istnieje w dostępności oferty.`);
  }
  if (readSizeState(offer, size).available === 0) return null;
  return { ...(await buildSizeOffer(offer, size, signal)), ...SALE_TERMS };
}

/**
 * The `external.id` that `buildSizeOffer` gives to this size: from the signature saved in the offer, and from the
 * product only when there is none. A brand or a code corrected later must not hide an offer that Allegro already has.
 * Null when the offer has no data for it, so nothing could have been created. It needs nothing else, so an incomplete
 * or a legacy offer without stock is not refused.
 */
export async function readExternalId(
  offer: OfferWithId,
  size: string,
): Promise<string | null> {
  const { SKU } = offer;
  if (!SKU) return null;
  if (offer.signature) {
    return buildExternalId({ signature: offer.signature, SKU, size });
  }
  if (!offer.productId) return null;
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    offer.productId,
  );
  const variant = product && getVariant(product, offer.colorVariantName);
  if (!variant) return null;
  const signature = buildSignature(product, getColorVariantName(variant));
  return buildExternalId({ signature, SKU, size });
}

/** Runs a step before the creation: whatever fails in it, except our own refusal, can be tried again. */
async function beforeCreating<T>(
  offerId: string,
  step: () => Promise<T>,
): Promise<T> {
  try {
    return await step();
  } catch (error) {
    if (error instanceof AppError && error.code !== "EXTERNAL") throw error;
    throw new RetryableError(
      reportFailure("offers.prepareSizeOffer", error, offerId),
    );
  }
}

/** Allegro answered and did not create the offer. A timeout or a 5xx leaves the outcome unknown. */
const isRefusal = (error: unknown): boolean =>
  error instanceof AllegroError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408;

/** Forgets the id of an offer that Allegro no longer has, so that a new one can be created. */
async function forgetAllegroId(
  offerId: string,
  size: string,
  goneId: string,
): Promise<void> {
  const ref = adminDB.collection("offers").doc(offerId);
  const field = new FieldPath("allegroOffersIds", "AL1", size);
  await adminDB.runTransaction(async (transaction) => {
    const saved = (await transaction.get(ref)).get(field);
    if (saved === goneId) transaction.update(ref, field, FieldValue.delete());
  });
}

/** The Allegro offer of one size, with the price of that size when it has its own. */
async function buildSizeOffer(
  offer: OfferWithId,
  size: string,
  signal: AbortSignal,
): Promise<AllegroOffer> {
  if (!offer.SKU) refuse("Brak SKU w ofercie.");
  const productId = offer.productId || (await findProductId(offer));
  if (productId && !offer.productId) await patchOffer(offer.id, { productId });

  const { price } = readSizeState(offer, size);
  const priced = price
    ? { ...offer, sellingPrices: { ...offer.sellingPrices, AL1: price } }
    : offer;
  return productId
    ? fromProduct(priced, productId, offer.SKU, size, signal)
    : fromLegacyProduct(priced, size, signal);
}

async function fromProduct(
  offer: OfferWithId,
  productId: string,
  SKU: string,
  size: string,
  signal: AbortSignal,
): Promise<AllegroOffer> {
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  if (!product) refuse("Nie znaleziono produktu dla oferty.");
  const sizingTable = await readSizingTable(product.sizingTableId);
  const insoleLength = findInsoleLength(sizingTable, size);
  if (!insoleLength) {
    refuse(`Rozmiar ${size} nie istnieje w tabeli rozmiarów.`);
  }
  const colorVariant = getVariant(product, offer.colorVariantName);
  if (!colorVariant) {
    refuse(
      `Nie znaleziono wariantu kolorystycznego '${offer.colorVariantName ?? ""}' w produkcie.`,
    );
  }
  const images = getVariantImages(product.editedPhotos, offer.colorVariantName);
  if (images.length === 0) refuse("Brak zdjęć produktu dla danego wariantu.");

  return buildProductOffer(
    {
      offer,
      SKU,
      product,
      colorVariant,
      sizingTable,
      images,
      ...(await readAllegroCategory(product.categoryId, signal)),
    },
    insoleLength,
  );
}

async function fromLegacyProduct(
  offer: OfferWithId,
  size: string,
  signal: AbortSignal,
): Promise<AllegroOffer> {
  if (!offer.legacyProductId) {
    refuse(
      "Oferta nie ma przypisanego produktu i nie udało się go automatycznie dopasować po signature. Brak legacyProductId, aby odtworzyć ofertę z danych legacy.",
    );
  }
  const { data: legacy } = await getDocumentFromAdminDB<LegacyProductWithId>(
    "legacyProducts",
    offer.legacyProductId,
  );
  if (!legacy) refuse("Nie znaleziono legacyProduct dla oferty.");

  return buildLegacyOffer({
    offer,
    legacy,
    size,
    sizingTable: await readSizingTable(legacy.sizingTableId),
    ...(await readAllegroCategory(legacy.categoryId, signal)),
  });
}

export async function readSizingTable(
  id: string | undefined,
): Promise<SizingTableWithId> {
  if (!id) refuse("Produkt nie ma przypisanej tabeli rozmiarów.");
  const { data } = await getDocumentFromAdminDB<SizingTableWithId>(
    "sizingTables",
    id,
  );
  return data ?? refuse("Nie znaleziono tabeli rozmiarów.");
}

/** The Allegro category with everything that depends only on it and on the account. */
export async function readAllegroCategory(
  categoryId: string | undefined,
  signal?: AbortSignal,
) {
  const { data: category } = categoryId
    ? await getDocumentFromAdminDB<CategoryWithId>("categories", categoryId)
    : { data: null };
  const allegroCategoryId = category?.allegroCategoryId;
  if (!allegroCategoryId) {
    refuse("Brak allegroCategoryId dla kategorii produktu.");
  }
  const [parameterNames, producers] = await Promise.all([
    getProductParametersNames(allegroCategoryId, signal),
    getResponsibleProducers(signal),
  ]);
  return { allegroCategoryId, parameterNames, producers };
}

/** Offers synced from Allegro have no product id. The signature may point at exactly one product. */
async function findProductId(offer: OfferWithId): Promise<string | null> {
  const { manufacturerCode, colorVariantName } = parseSignature(
    offer.signature,
  );
  if (!manufacturerCode || !colorVariantName) return null;

  const products = await getDocumentsFromAdminDB<ProductWithId>(
    "products",
    (ref) => ref.where("manufacturerCode", "==", manufacturerCode),
  );
  const matching = products.filter((product) =>
    getVariant(product, colorVariantName),
  );
  return matching.length === 1 ? matching[0].id : null;
}

function refuse(reason: string): never {
  throw new AppError("CONFLICT", reason);
}
