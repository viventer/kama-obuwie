import "server-only";

import { choosingSizeImageFilePath } from "@/lib/constants";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import type {
  CategoryWithId,
  ProductWithId,
  SizingTableWithId,
} from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { getImagesUrls, getImageUrl } from "@/server/storage-urls";
import type { connectedOfferData, StoreProductPageData } from "../schemas";

type PageData = Omit<StoreProductPageData, "choosingSizeImageUrl">;

async function getChoosingSizeImageUrl(): Promise<string | undefined> {
  try {
    const url = await getImageUrl(choosingSizeImageFilePath);
    return url || undefined;
  } catch (error) {
    console.error("Błąd podczas pobierania obrazka z instrukcją:", error);
    return undefined;
  }
}

async function getSizingTable(
  sizingTableId: string | undefined,
): Promise<SizingTableWithId | undefined> {
  if (!sizingTableId) return undefined;
  const { data } = await getDocumentFromAdminDB<SizingTableWithId>(
    "sizingTables",
    sizingTableId,
  );
  return data ?? undefined;
}

/**
 * The page of `/product/<id>`. A product with photos and a category has its own page. Any other id is the id of an offer
 * of a legacy product (one synced from Allegro).
 */
export async function getStoreProductPageData({
  id,
}: {
  id: string;
}): Promise<StoreProductPageData | null> {
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    id,
  );

  const page =
    product?.editedPhotos && product.categoryId
      ? await getProductPage(product, product.categoryId)
      : await getLegacyOfferPage(id);
  if (!page) return null;

  return { ...page, choosingSizeImageUrl: await getChoosingSizeImageUrl() };
}

async function getProductPage(
  product: ProductWithId,
  categoryId: string,
): Promise<PageData | null> {
  const { data: category } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    categoryId,
  );
  if (!category) return null;

  const photosByVariant = new Map<
    string,
    NonNullable<typeof product.editedPhotos>
  >();
  for (const photo of product.editedPhotos ?? []) {
    if (!photo.colorVariantName) continue;
    const photos = photosByVariant.get(photo.colorVariantName) ?? [];
    photos.push(photo);
    photosByVariant.set(photo.colorVariantName, photos);
  }

  const imagesUrls: Record<string, string[]> = {};
  const aiCoCreatedImageUrls: Record<string, string[]> = {};
  for (const [variantName, photos] of photosByVariant) {
    imagesUrls[variantName] = [];
    const urls = await getImagesUrls(photos.map((photo) => photo.filePath));
    if (!urls) continue;
    imagesUrls[variantName] = urls;
    aiCoCreatedImageUrls[variantName] = photos
      .map((photo, index) => (photo.isAiCoCreated ? urls[index] : null))
      .filter((url): url is string => Boolean(url));
  }

  const offersData: Record<string, OfferWithId> = {};
  for (const [variantName, offerId] of Object.entries(
    product.offersIds ?? {},
  )) {
    if (typeof offerId !== "string" || offerId.trim().length === 0) continue;
    const { data: offer } = await getDocumentFromAdminDB<OfferWithId>(
      "offers",
      offerId,
    );
    if (offer) offersData[variantName] = offer;
  }

  return {
    imagesUrls,
    aiCoCreatedImageUrls,
    productData: {
      id: product.id,
      brand: product.brand,
      manufacturerCode: product.manufacturerCode,
      colorVariants: product.colorVariants || [],
      parameters: product.parameters,
      description: product.description,
    },
    category,
    offersData,
    sizingTable: await getSizingTable(product.sizingTableId),
  };
}

async function getLegacyOfferPage(offerId: string): Promise<PageData | null> {
  const { data: offer } = await getDocumentFromAdminDB<OfferWithId>(
    "offers",
    offerId,
  );
  if (!offer?.legacyProductId) return null;

  const { data: legacy } = await getDocumentFromAdminDB<LegacyProductWithId>(
    "legacyProducts",
    offer.legacyProductId,
  );
  if (!legacy?.categoryId) return null;

  const parsed = parseSignature(offer.signature || "");
  const colorVariantName =
    legacy.colorVariantName ||
    offer.colorVariantName ||
    parsed.colorVariantName;
  if (!colorVariantName) return null;

  const { data: category } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    legacy.categoryId,
  );
  if (!category) return null;

  const legacyImages = legacy.imagesUrls?.[colorVariantName];
  const imagesUrls = {
    [colorVariantName]: legacyImages?.length
      ? legacyImages
      : offer.thumbnail
        ? [offer.thumbnail]
        : [],
  };

  const knownVariants = legacy.colorVariants ?? [];
  const colorVariants = knownVariants.some(
    (variant) => getColorVariantName(variant) === colorVariantName,
  )
    ? knownVariants
    : [{ color: colorVariantName }];

  const connectedOffers: connectedOfferData[] = [];
  for (const connectedOfferId of offer.connectedOffers || []) {
    if (connectedOfferId === offer.id) continue;
    const { data: connectedOffer } = await getDocumentFromAdminDB<OfferWithId>(
      "offers",
      connectedOfferId,
    );
    if (!connectedOffer) continue;
    const connectedColorVariantName =
      connectedOffer.colorVariantName ||
      parseSignature(connectedOffer.signature || "").colorVariantName;
    if (!connectedColorVariantName) continue;
    connectedOffers.push({
      offerId: connectedOffer.id,
      thumbnail: connectedOffer.thumbnail || "",
      colorVariantName: connectedColorVariantName,
    });
  }

  return {
    imagesUrls,
    aiCoCreatedImageUrls: {},
    productData: {
      id: offerId,
      brand: legacy.brand,
      manufacturerCode:
        legacy.manufacturerCode || parsed.manufacturerCode || "",
      colorVariants,
      parameters: legacy.parameters || { required: {}, optional: {} },
      description: legacy.allegroDescription,
    },
    category,
    offersData: { [colorVariantName]: offer },
    sizingTable: await getSizingTable(legacy.sizingTableId),
    connectedOffers,
  };
}
