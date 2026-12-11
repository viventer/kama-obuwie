import "server-only";

import { mapWithConcurrency } from "@/lib/other";
import { getColorVariantName } from "@/modules/catalog/components/helpers/productsHelpers";
import type {
  ColorVariant,
  EditedPhoto,
  ProductWithId,
} from "@/modules/catalog/schemas";
import { updateProduct } from "@/modules/catalog/server/service";
import { generateUniqueSKU } from "@/modules/catalog/server/skuInternal";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import { getImagesUrls } from "@/server/storage-urls";
import type { PostOffer, SavedWithWarnings } from "../action-schemas";
import type { AllegroOffer, Offer, OfferWithId } from "../schemas";
import { createAllegroOffer } from "./allegro/offers";
import { buildProductOffer, type VariantSource } from "./allegro/productOffer";
import {
  type FailedSize,
  readAllegroCategory,
  readSizingTable,
} from "./allegro/sizeOffers";
import { reportFailure } from "./failure";
import { addOfferToGmc } from "./gmc/sync";
import { readOffer } from "./queries";
import { insertOffer, patchOffer } from "./store";

/** Offers of one product sent to Allegro at once. */
const CONCURRENCY = 4;

const SALE_TERMS = {
  payments: { invoice: "VAT" },
  taxSettings: { rates: [{ rate: "23.00", countryCode: "PL" }] },
} satisfies Partial<AllegroOffer>;

/** The offer of a product that waits for "Wystaw ofertę". Creates it when there is none. */
export async function createOfferDraft(
  actor: Actor,
  productId: string,
): Promise<{ offerId: string; isNew: boolean }> {
  authorize(actor, "panel.access");
  const existing = await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref.where("productId", "==", productId).limit(1),
  );
  if (existing) return { offerId: existing[0].id, isNew: false };
  return { offerId: await insertOffer({ productId }), isNew: true };
}

/**
 * Publishes a product: one offer per color variant here, then one Allegro offer per size, then Google. When Allegro
 * refuses the very first size, nothing is published and the form can be sent again. After that the product is done:
 * refused sizes are warnings and can be published from "Zmień dostępność".
 */
export async function postOffer(
  actor: Actor,
  { offerId, values }: PostOffer,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const draft = await readOffer(offerId);
  if (!draft?.productId) {
    throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
  }
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    draft.productId,
  );
  if (!product) throw new AppError("NOT_FOUND", "Produkt nie istnieje.");
  const variants = readVariants(product);
  const sizingTable = await readSizingTable(product.sizingTableId);
  const category = await readAllegroCategory(product.categoryId);

  const saved = await saveVariantOffers(draft, product, variants, values);
  const offersIds = Object.fromEntries(saved.map((v) => [v.name, v.offer.id]));
  const SKU = Object.fromEntries(saved.map((v) => [v.name, v.offer.SKU]));

  const warnings: string[] = [];
  const notInGmc: string[] = [];
  let isPublished = false;
  for (const { name, colorVariant, photos, offer } of saved) {
    const images = await getImagesUrls(photos.map((photo) => photo.filePath));
    const { ids, failed } = await createSizes(
      {
        offer,
        SKU: offer.SKU,
        product,
        colorVariant,
        sizingTable,
        images: images ?? [],
        ...category,
      },
      { stopOnFirstFailure: !isPublished },
    );
    isPublished = true;
    for (const { size, reason } of failed) {
      warnings.push(`${name}, rozmiar ${size} (Allegro): ${reason}`);
    }

    await patchOffer(offer.id, { allegroOffersIds: { AL1: ids } });
    await updateProduct(actor, product.id, {
      offersIds,
      SKU,
      creationStage: "done",
    });

    if (values.addToMerchantCenter) {
      const title = values.merchantCenterTitle?.[name]?.trim() ?? offer.title;
      try {
        await patchOffer(offer.id, { merchantCenterData: { title } });
        await addOfferToGmc({ ...offer, merchantCenterData: { title } });
      } catch (error) {
        reportFailure("offers.postOffer.gmc", error, offer.id);
        notInGmc.push(name);
      }
    }
  }
  if (notInGmc.length > 0) {
    warnings.push(
      `Oferta wystawiona, ale nie dodano do Merchant Center: ${notInGmc.join(", ")}`,
    );
  }
  return { warnings };
}

type Variant = {
  name: string;
  colorVariant: ColorVariant;
  photos: EditedPhoto[];
};

function readVariants(product: ProductWithId): Variant[] {
  if (!product.colorVariants?.length) {
    throw new AppError("CONFLICT", "Produkt nie ma wariantów kolorystycznych");
  }
  return product.colorVariants.map((colorVariant) => {
    const name = getColorVariantName(colorVariant);
    const photos = (product.editedPhotos ?? []).filter(
      (photo) => photo.colorVariantName === name,
    );
    if (photos.length === 0) {
      throw new AppError("CONFLICT", `Brak zdjęć produktu: ${name}`);
    }
    return { name, colorVariant, photos };
  });
}

/** The draft becomes the offer of the first variant. Offers left by an earlier failed try are used again. */
async function saveVariantOffers(
  draft: OfferWithId,
  product: ProductWithId,
  variants: Variant[],
  values: PostOffer["values"],
) {
  const {
    title,
    EAN,
    addToMerchantCenter: _gmc,
    merchantCenterTitle: _gmcTitle,
    ...shared
  } = values;
  const offersOfProduct =
    (await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
      ref.where("productId", "==", product.id),
    )) ?? [];

  const saved = [];
  for (const [index, variant] of variants.entries()) {
    const { name, photos } = variant;
    const data = {
      ...shared,
      title: title[name],
      EAN: EAN?.[name] ?? {},
      colorVariantName: name,
      signature:
        `${product.brand || ""} ${product.manufacturerCode}`.trim() +
        ` ${name}`,
      thumbnail: photos[0].filePath,
      SKU: await generateUniqueSKU(),
      productId: product.id,
      initialSellingPrices: shared.sellingPrices,
    } satisfies Offer;

    const isDraft = !draft.colorVariantName || draft.colorVariantName === name;
    const existingId =
      offersOfProduct.find(
        (offer) => offer.colorVariantName === name && !offer.allegroOffersIds,
      )?.id ?? (index === 0 && isDraft ? draft.id : undefined);
    if (existingId) await patchOffer(existingId, data);
    const id = existingId ?? (await insertOffer(data));
    saved.push({ ...variant, offer: { ...data, id } });
  }
  return saved;
}

async function createSizes(
  source: VariantSource,
  { stopOnFirstFailure }: { stopOnFirstFailure: boolean },
): Promise<{ ids: Record<string, string>; failed: FailedSize[] }> {
  const ids: Record<string, string> = {};
  const failed: FailedSize[] = [];
  const [first, ...others] = source.sizingTable.insoleLengths;

  const create = async (insoleLength: typeof first) => {
    const offer = await buildProductOffer(source, insoleLength);
    ids[insoleLength.size] = await createAllegroOffer({
      ...offer,
      ...SALE_TERMS,
    });
  };
  const createOrReport = async (insoleLength: typeof first) => {
    const { size } = insoleLength;
    try {
      await create(insoleLength);
    } catch (error) {
      const reason = reportFailure("offers.postOffer", error, source.SKU);
      failed.push({ size, reason });
    }
  };

  if (!first) throw new AppError("CONFLICT", "Tabela rozmiarów jest pusta.");
  await (stopOnFirstFailure ? create(first) : createOrReport(first));
  await mapWithConcurrency(others, CONCURRENCY, createOrReport);
  return { ids, failed };
}
