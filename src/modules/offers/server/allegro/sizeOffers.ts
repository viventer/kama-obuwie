import "server-only";

import { randomUUID } from "node:crypto";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { AllegroError } from "@/integrations/allegro/client";
import { getVariant, getVariantImages } from "@/modules/catalog/colorVariants";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type {
  CategoryWithId,
  ProductWithId,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import { getProductParametersNames } from "@/modules/catalog/server/queries";
import type { AllegroOffer, OfferWithId } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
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
 * Sends the patch of every size to Allegro, all sizes in parallel. A size without an Allegro offer, or with one that
 * Allegro no longer has, gets a new offer first, unless its stock is 0. One failed size does not stop the others.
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
        if (allegroId) await patchAllegroOffer(allegroId, patch);
        if (warning) return { size, reason: warning };
      } catch (error) {
        const reason = reportFailure("offers.updateSize", error, offer.id);
        return { size, reason };
      }
    }),
  );
  return results.filter((result) => result !== undefined);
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
 * Returns the id of the offer, or null for a size without stock. `warning` (in Polish): the offer exists, but Allegro
 * did not take a stock changed in the meantime. A second call does not repair that.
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
  // After an earlier attempt with an unknown outcome only a success settles whether the offer exists.
  const releaseAfterFailure = async () => {
    if (lock === "new") await release();
  };

  let prepared: Awaited<ReturnType<typeof prepareSizeOffer>>;
  try {
    prepared = await beforeCreating(offerId, () =>
      prepareSizeOffer(offerId, size, signal),
    );
  } catch (error) {
    await releaseAfterFailure();
    throw error;
  }
  if ("allegroId" in prepared) {
    await release();
    return prepared;
  }

  const { allegroOffer, foundId } = prepared;
  let allegroId = foundId;
  if (!allegroId) {
    try {
      allegroId = await createAllegroOffer(allegroOffer, signal);
    } catch (error) {
      if (isRefusal(error)) await releaseAfterFailure();
      throw error;
    }
  }
  try {
    await adminDB
      .collection("offers")
      .doc(offerId)
      .update(new FieldPath("allegroOffersIds", "AL1", size), allegroId);
  } catch (error) {
    // The offer exists, so this is not a refusal: the next attempt finds it by its `external.id`.
    logError("offers.saveAllegroId", error, `${offerId} ${size} ${allegroId}`);
    throw new Error("The id of a new Allegro offer was not saved");
  }

  const warning = await sendChangedStock(
    offerId,
    size,
    allegroId,
    // Nobody knows with what stock a found offer was created.
    foundId ? undefined : allegroOffer.stock.available,
    signal,
  );
  await release();
  return { allegroId, ...(warning ? { warning } : {}) };
}

/** The request for a new offer and the offer Allegro already has, or the result when there is nothing to create. */
async function prepareSizeOffer(
  offerId: string,
  size: string,
  signal: AbortSignal,
): Promise<
  | { allegroId: string | null }
  | {
      allegroOffer: AllegroOffer & { external: { id: string } };
      foundId: string | null;
    }
> {
  const offer = await requireOffer(offerId);
  const savedId = offer.allegroOffersIds?.AL1?.[size];
  if (savedId) return { allegroId: savedId };
  if (!offer.availability[size]) {
    refuse(`Rozmiar ${size} nie istnieje w dostępności oferty.`);
  }
  if (readStock(offer, size) === 0) return { allegroId: null };

  const { external, ...content } = await buildSizeOffer(offer, size, signal);
  if (!external) refuse("Brak external.id oferty.");
  // Always, and right before the creation: an interrupted attempt of anyone may have left an offer without a saved id.
  const foundId = await findAllegroOfferByExternalId(external.id, signal);
  return { allegroOffer: { ...content, external, ...SALE_TERMS }, foundId };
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

const readStock = (offer: OfferWithId, size: string): number =>
  Number(offer.availability[size]?.value) || 0;

/**
 * A sale in the shop before the id was saved did not reach Allegro. After it the sale sends the stock itself, so the
 * stock is read again after each change. Returns a warning when Allegro refuses the new stock.
 */
async function sendChangedStock(
  offerId: string,
  size: string,
  allegroId: string,
  sent: number | undefined,
  signal: AbortSignal,
): Promise<string | undefined> {
  try {
    for (let known = sent, tries = 0; tries < 3; tries++) {
      const current = readStock(await requireOffer(offerId), size);
      if (current === known) return undefined;
      await patchAllegroOffer(allegroId, getStockPatch(current), signal);
      known = current;
    }
    return undefined;
  } catch (error) {
    const reason = reportFailure("offers.newOfferStock", error, offerId);
    return `Oferta powstała, ale jej stan na Allegro może być nieaktualny: ${reason}`;
  }
}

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

  const sizePrice = offer.allegroIndividualPrices?.[size]?.value;
  const priced = sizePrice
    ? { ...offer, sellingPrices: { ...offer.sellingPrices, AL1: sizePrice } }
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
    getProductParametersNames(allegroCategoryId),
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
