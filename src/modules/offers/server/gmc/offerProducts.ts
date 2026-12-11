import "server-only";

import type { MerchantCenterFootwearProduct } from "@/integrations/gmc/schemas";
import { stripEmoji } from "@/lib/encoding";
import { getColorVariantName } from "@/modules/catalog/components/helpers/productsHelpers";
import type { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import { parseProductDescription } from "@/modules/catalog/productInfo";
import type {
  CategoryWithId,
  ColorVariant,
  ProductParameters,
  ProductWithId,
} from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import { AppError } from "@/server/errors";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { getImagesUrls, getImageUrl } from "@/server/storage-urls";
import { isValidUrl } from "../../components/helpers/validation";
import {
  type GetFootwearProductPayload,
  getMerchantCenterFootwearProduct,
} from "./footwearProduct";

/** The product data Merchant Center needs, read from a product or from a legacy product. */
type ProductSource = {
  productData: GetFootwearProductPayload["productData"];
  colorVariantName: string;
  categoryId: string;
};

function refuse(reason: string): never {
  throw new AppError("CONFLICT", reason);
}

/** One Merchant Center product per size of the offer. Throws with the reason when the offer lacks some data. */
export async function buildGmcProducts(
  offer: OfferWithId,
): Promise<MerchantCenterFootwearProduct[]> {
  if (!offer.SKU) {
    refuse(`Oferta (ID: ${offer.id}) nie ma ustawionego SKU.`);
  }
  const { productData, colorVariantName, categoryId } =
    await readProductSource(offer);

  if (!offer.thumbnail) {
    refuse(`Oferta (ID: ${offer.id}) nie ma pola thumbnail.`);
  }
  const { data: category } = await getDocumentFromAdminDB<CategoryWithId>(
    "categories",
    categoryId,
  );
  if (!category) {
    refuse(
      `Oferta (ID: ${offer.id}) ma nieprawidłowy categoryId='${categoryId}', brak kategorii w DB.`,
    );
  }
  const thumbnailUrl = isValidUrl(offer.thumbnail)
    ? offer.thumbnail
    : await getImageUrl(offer.thumbnail);
  if (!thumbnailUrl) {
    refuse(
      `Oferta (ID: ${offer.id}) ma niepoprawny thumbnail ('${offer.thumbnail}') i nie udało się go pobrać.`,
    );
  }

  const offerData = {
    SKU: offer.SKU,
    title: offer.merchantCenterData?.title ?? offer.title,
    availability: offer.availability,
    sellingPrices: offer.sellingPrices,
    id: offer.id,
    colorVariantName,
  };
  return Object.keys(offer.availability).map((size) =>
    getMerchantCenterFootwearProduct({
      offerData,
      productData,
      category,
      thumbnailUrl,
      size,
    }),
  );
}

async function readProductSource(offer: OfferWithId): Promise<ProductSource> {
  if (offer.productId) {
    const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
      "products",
      offer.productId,
    );
    if (product) return fromProduct(offer, product);
  } else if (offer.legacyProductId) {
    const { data: legacy } = await getDocumentFromAdminDB<LegacyProductWithId>(
      "legacyProducts",
      offer.legacyProductId,
    );
    if (legacy) return fromLegacyProduct(offer, legacy);
  } else {
    refuse(
      `Oferta (ID: ${offer.id}) nie ma powiązanego productId ani legacyProductId.`,
    );
  }
  return refuse(
    `Nie można znaleźć produktu powiązanego z ofertą (ID: ${offer.id}).`,
  );
}

async function fromProduct(
  offer: OfferWithId,
  product: ProductWithId,
): Promise<ProductSource> {
  const { colorVariantName } = offer;
  if (!colorVariantName) {
    refuse(`Oferta (ID: ${offer.id}) nie ma ustawionego colorVariantName.`);
  }
  const colorVariant = product.colorVariants?.find(
    (variant) => getColorVariantName(variant) === colorVariantName,
  );
  if (!colorVariant) {
    refuse(
      `Oferta (ID: ${offer.id}) ma colorVariantName='${colorVariantName}', ale produkt nie zawiera takiego wariantu.`,
    );
  }
  const photos = (product.editedPhotos ?? []).filter(
    (photo) => photo.colorVariantName === colorVariantName,
  );
  if (photos.length === 0) {
    refuse(
      `Oferta (ID: ${offer.id}) nie ma zdjęć edytowanych dla colorVariantName='${colorVariantName}'.`,
    );
  }
  // The first photo is the thumbnail, sent as imageLink.
  const additionalPhotos = photos.slice(1);
  const imagesUrls =
    additionalPhotos.length === 0
      ? []
      : await getImagesUrls(additionalPhotos.map((photo) => photo.filePath));
  if (imagesUrls === null) {
    refuse(
      `Oferta (ID: ${offer.id}) ma zdjęcia, ale nie udało się pobrać adresów URL obrazów.`,
    );
  }
  if (!product.categoryId) {
    refuse(
      `Oferta (ID: ${offer.id}) nie ma przypisanej kategorii (categoryId).`,
    );
  }

  const signature = parseSignature(offer.signature || "");
  const { salesDescription } = parseProductDescription(product.description);
  return {
    colorVariantName,
    categoryId: product.categoryId,
    productData: {
      id: product.id,
      brand: product.brand || signature.brand,
      manufacturerCode:
        product.manufacturerCode || signature.manufacturerCode || "",
      parameters: product.parameters,
      colorVariant,
      imagesUrls,
      description: salesDescription ? stripEmoji(salesDescription) : "",
    },
  };
}

function fromLegacyProduct(
  offer: OfferWithId,
  legacy: LegacyProductWithId,
): ProductSource {
  const signature = parseSignature(offer.signature || "");
  const colorVariantName =
    offer.colorVariantName ||
    legacy.colorVariantName ||
    signature.colorVariantName;
  if (!colorVariantName) {
    refuse(
      `Oferta (ID: ${offer.id}) nie ma colorVariantName (ani w ofercie, ani w legacyProduct, ani w signature).`,
    );
  }
  const imagesUrls = legacy.imagesUrls?.[colorVariantName];
  if (!imagesUrls || imagesUrls.length === 0) {
    refuse(
      `Oferta (ID: ${offer.id}) pochodzi z legacyProduct, ale brak zdjęć dla colorVariantName='${colorVariantName}'.`,
    );
  }
  if (!legacy.categoryId) {
    refuse(`Oferta (ID: ${offer.id}) pochodzi z legacyProduct bez categoryId.`);
  }

  const { salesDescription } = parseProductDescription(
    legacy.allegroDescription,
  );
  return {
    colorVariantName,
    categoryId: legacy.categoryId,
    productData: {
      // The product page of a legacy product lives under the offer id.
      id: offer.id,
      brand: legacy.brand || signature.brand,
      manufacturerCode:
        legacy.manufacturerCode || signature.manufacturerCode || "",
      parameters:
        legacy.parameters ||
        ({ required: {}, optional: {} } as ProductParameters),
      colorVariant:
        legacy.colorVariants?.find(
          (variant) => getColorVariantName(variant) === colorVariantName,
        ) ?? ({ color: colorVariantName } as ColorVariant),
      imagesUrls,
      description: salesDescription ? stripEmoji(salesDescription) : "",
    },
  };
}
