import "server-only";

import type { MerchantCenterFootwearProduct } from "@/integrations/gmc/schemas";
import { publicEnv } from "@/lib/public-env";
import { LegacyProductWithId } from "@/modules/catalog/legacy-schemas";
import {
  CategoryWithId,
  ColorVariant,
  ProductWithId,
} from "@/modules/catalog/schemas";
import {
  getOfferPriceForDTC,
  moneyValueToMicros,
} from "@/modules/offers/prices";
import { OfferWithId } from "@/modules/offers/schemas";
import { buildProductPagePath } from "@/modules/storefront/productUrl";
import { AppError } from "@/server/errors";

const NO_BRAND_SENTINELS = new Set(["bez marki"]);
const MAX_ADDITIONAL_IMAGE_LINKS = 10;

export function normalizeMerchantCenterBrand(
  brand?: string,
): string | undefined {
  const trimmed = brand?.trim();
  if (!trimmed) return undefined;
  if (NO_BRAND_SENTINELS.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

export function getMerchantCenterItemGroupId({
  brand,
  manufacturerCode,
}: {
  brand?: string;
  manufacturerCode: string;
}): MerchantCenterFootwearProduct["productAttributes"]["itemGroupId"] {
  if (brand) {
    return `${brand}-${manufacturerCode}`;
  }
  return manufacturerCode;
}

export function getGmcSizeAvailability(
  value: string,
): "in_stock" | "out_of_stock" {
  return Number(value) > 0 ? "in_stock" : "out_of_stock";
}

export function getMerchantCenterProductGender(
  rootCategory: CategoryWithId["rootCategory"],
): MerchantCenterFootwearProduct["productAttributes"]["gender"] | undefined {
  const genderMap: Record<
    string,
    MerchantCenterFootwearProduct["productAttributes"]["gender"]
  > = {
    "obuwie damskie": "female",
    "obuwie męskie": "male",
    "obuwie dziecięce": "unisex",
  };

  return genderMap[rootCategory];
}

export function getMerchantCenterProductMaterial(
  parameters: ProductWithId["parameters"] | LegacyProductWithId["parameters"],
): MerchantCenterFootwearProduct["productAttributes"]["material"] | null {
  if (!parameters) return null;

  const materialParam =
    parameters.required?.["materiał zewnętrzny"] ||
    parameters.required?.["materiał"] ||
    parameters.optional?.["materiał zewnętrzny"] ||
    parameters.optional?.["materiał"];

  if (materialParam) {
    return materialParam as string;
  }

  return null;
}

export type GetFootwearProductPayload = {
  offerData: Pick<
    OfferWithId,
    | "SKU"
    | "title"
    | "availability"
    | "sellingPrices"
    | "id"
    | "colorVariantName"
  >;
  productData: {
    id: string;
    brand?: string;
    manufacturerCode: string;
    imagesUrls: string[];
    description?: string;
    parameters: ProductWithId["parameters"] | LegacyProductWithId["parameters"];
    colorVariant: ColorVariant;
  };
  category: CategoryWithId;
  thumbnailUrl: string;
  size: string;
};

export function getMerchantCenterFootwearProduct(
  payload: GetFootwearProductPayload,
): MerchantCenterFootwearProduct {
  const { offerData, productData, category, thumbnailUrl, size } = payload;

  if (!offerData.SKU) {
    throw new AppError(
      "CONFLICT",
      `Brak SKU dla oferty o ID: ${offerData.id}. Nie można utworzyć produktu Merchant Center.`,
    );
  }

  const price = getOfferPriceForDTC(offerData.sellingPrices);
  if (!price) {
    throw new AppError(
      "CONFLICT",
      `Brak ceny DTC dla oferty o ID: ${offerData.id} i SKU: ${offerData.SKU}`,
    );
  }

  const gender = getMerchantCenterProductGender(category.rootCategory);
  if (!gender) {
    throw new AppError(
      "CONFLICT",
      `Nie można wyznaczyć gender dla rootCategory='${category.rootCategory}' (oferta ID: ${offerData.id}).`,
    );
  }

  const brand = normalizeMerchantCenterBrand(productData.brand);
  const manufacturerCode = productData.manufacturerCode?.trim() || "";
  const mpn = manufacturerCode || undefined;
  const hasIdentifiers = Boolean(brand && mpn);

  const additionalImageLinks = productData.imagesUrls
    .filter((url) => Boolean(url))
    .slice(0, MAX_ADDITIONAL_IMAGE_LINKS);

  const merchantProduct: MerchantCenterFootwearProduct = {
    offerId: `${offerData.SKU}r${size}`,
    contentLanguage: "pl",
    feedLabel: "PL",
    productAttributes: {
      title: `${offerData.title} ${size}`,
      link: `https://${
        publicEnv.nodeEnv == "production"
          ? "kama-obuwie.pl"
          : "kama-obuwie-dev--kama-obuwie-ap.europe-west4.hosted.app"
      }${buildProductPagePath({
        id: productData.id,
        colorVariantName: offerData.colorVariantName,
        rootCategory: category.rootCategory,
        categoryName: category.name,
      })}`,
      imageLink: thumbnailUrl,
      ...(additionalImageLinks.length > 0 ? { additionalImageLinks } : {}),
      availability: getGmcSizeAvailability(offerData.availability[size].value),
      condition: "new",
      price: {
        amountMicros: moneyValueToMicros(price),
        currencyCode: "PLN",
      },
      googleProductCategory: "187",
      productTypes: [`${category.rootCategory} > ${category.name}`],
      color: productData.colorVariant.color,
      gender,
      ageGroup: category.rootCategory === "obuwie dziecięce" ? "kids" : "adult",
      size,
      sizeSystem: "EU",
      sizeTypes: ["regular"],
      identifierExists: hasIdentifiers ? undefined : false,
    },
  };

  if (mpn) {
    merchantProduct.productAttributes.mpn = mpn;
    merchantProduct.productAttributes.itemGroupId =
      getMerchantCenterItemGroupId({
        brand,
        manufacturerCode: mpn,
      });
  }

  if (productData.description) {
    merchantProduct.productAttributes.description = productData.description;
  }

  const material = getMerchantCenterProductMaterial(productData.parameters);
  if (material) {
    merchantProduct.productAttributes.material = material;
  }

  if (brand) {
    merchantProduct.productAttributes.brand = brand;
  }

  return merchantProduct;
}
