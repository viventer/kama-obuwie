import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import { AllegroError } from "@/integrations/allegro/client";
import { getColorVariantName } from "@/modules/catalog/components/helpers/productsHelpers";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type {
  CategoryWithId,
  ProductWithId,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import { getProductParametersNames } from "@/modules/catalog/server/allegroProducts";
import type { AllegroOffer, OfferWithId } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import { getImagesUrls } from "@/server/storage-urls";
import { reportFailure } from "../failure";
import { patchOffer } from "../store";
import { buildLegacyOffer } from "./legacyOffer";
import {
  type AllegroOfferPatch,
  createAllegroOffer,
  patchAllegroOffer,
} from "./offers";
import { findInsoleLength } from "./productContent";
import { buildProductOffer } from "./productOffer";
import { getResponsibleProducers } from "./responsibleProducers";

export type FailedSize = { size: string; reason: string };

/**
 * Sends the patch of every size to Allegro, all sizes in parallel. A size without an Allegro offer, or with one that
 * Allegro no longer has, gets a new offer first. One failed size does not stop the others.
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
          }
        }
        await patchAllegroOffer(await createSizeOffer(offer.id, size), patch);
      } catch (error) {
        const reason = reportFailure("offers.updateSize", error, offer.id);
        return { size, reason };
      }
    }),
  );
  return results.filter((result) => result !== undefined);
}

/** Creates the Allegro offer of one size and saves its id. */
async function createSizeOffer(offerId: string, size: string): Promise<string> {
  const { data: offer } = await getDocumentFromAdminDB<OfferWithId>(
    "offers",
    offerId,
  );
  if (!offer) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
  if (!offer.SKU) refuse("Brak SKU w ofercie.");
  if (!offer.availability[size]) {
    refuse(`Rozmiar ${size} nie istnieje w dostępności oferty.`);
  }

  const productId = offer.productId || (await findProductId(offer));
  if (productId && !offer.productId) await patchOffer(offerId, { productId });

  const allegroOffer = productId
    ? await fromProduct(offer, productId, offer.SKU, size)
    : await fromLegacyProduct(offer, size);
  const allegroId = await createAllegroOffer(allegroOffer);
  await adminDB
    .collection("offers")
    .doc(offerId)
    .update(new FieldPath("allegroOffersIds", "AL1", size), allegroId);
  return allegroId;
}

async function fromProduct(
  offer: OfferWithId,
  productId: string,
  SKU: string,
  size: string,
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
  const colorVariant = product.colorVariants?.find(
    (variant) => getColorVariantName(variant) === offer.colorVariantName,
  );
  if (!colorVariant) {
    refuse(
      `Nie znaleziono wariantu kolorystycznego '${offer.colorVariantName ?? ""}' w produkcie.`,
    );
  }
  const images = await getImagesUrls(
    (product.editedPhotos ?? [])
      .filter((photo) => photo.colorVariantName === offer.colorVariantName)
      .map((photo) => photo.filePath),
  );
  if (!images?.length) refuse("Brak zdjęć produktu dla danego wariantu.");

  return buildProductOffer(
    {
      offer,
      SKU,
      product,
      colorVariant,
      sizingTable,
      images,
      ...(await readAllegroCategory(product.categoryId)),
    },
    insoleLength,
  );
}

async function fromLegacyProduct(
  offer: OfferWithId,
  size: string,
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
    ...(await readAllegroCategory(legacy.categoryId)),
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
export async function readAllegroCategory(categoryId: string | undefined) {
  const { data: category } = categoryId
    ? await getDocumentFromAdminDB<CategoryWithId>("categories", categoryId)
    : { data: null };
  const allegroCategoryId = category?.allegroCategoryId;
  if (!allegroCategoryId) {
    refuse("Brak allegroCategoryId dla kategorii produktu.");
  }
  const [parameterNames, producers] = await Promise.all([
    getProductParametersNames(allegroCategoryId),
    getResponsibleProducers(),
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
  const matching = (products ?? []).filter((product) =>
    product.colorVariants?.some(
      (variant) => getColorVariantName(variant) === colorVariantName,
    ),
  );
  return matching.length === 1 ? matching[0].id : null;
}

function refuse(reason: string): never {
  throw new AppError("CONFLICT", reason);
}
