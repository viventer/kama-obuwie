import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { updateProduct } from "@/modules/catalog/server/service";
import type { Offer } from "@/modules/offers/schemas";
import { parseSignature } from "@/modules/offers/signature";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";

// Products of the catalog that the synced offer belongs to.

export const getProductsBySignature = async (
  signature: string,
): Promise<ProductWithId[]> => {
  const parsed = parseSignature(signature);
  const colorVariantName = parsed.colorVariantName;
  const manufacturerCode = parsed.manufacturerCode;
  if (!colorVariantName || !manufacturerCode) {
    return [];
  }

  console.log(
    `🔍 Searching products: manufacturerCode="${manufacturerCode}", colorVariant="${colorVariantName}"`,
  );

  const productsQuery = adminDB
    .collection("products")
    .where("manufacturerCode", "==", manufacturerCode);

  const querySnapshot = await productsQuery.get();

  if (querySnapshot.empty) {
    console.log(
      `⚠️  No products found for manufacturerCode: ${manufacturerCode}`,
    );
    return [];
  }

  const products: ProductWithId[] = [];

  querySnapshot.forEach((doc) => {
    const productData = { ...doc.data(), id: doc.id } as ProductWithId;

    if (productData.colorVariants) {
      const hasMatchingVariant = productData.colorVariants.some(
        (variant) => getColorVariantName(variant) === colorVariantName,
      );

      if (hasMatchingVariant) {
        products.push(productData);
      }
    }
  });

  console.log(
    `✅ Found ${products.length} matching products for signature: ${signature}`,
  );
  return products;
};

export const updateOffersIdsForMatchingProductsStep = async (params: {
  actor: Actor;
  matchingProducts: ProductWithId[];
  existingOffer: Offer | null;
  colorVariantName?: string;
}): Promise<void> => {
  const { actor, matchingProducts, existingOffer, colorVariantName } = params;

  if (matchingProducts.length === 0) {
    console.log(
      `ℹ️  No matching products found for signature: ${existingOffer?.signature}, skipping offersIds update`,
    );
    return;
  }

  if (!existingOffer?.id) {
    console.log(
      `⚠️  Cannot update offersIds: existingOffer is null or missing ID for signature: ${existingOffer?.signature}`,
    );
    return;
  }

  if (!colorVariantName) {
    return;
  }

  console.log(
    `🔄 Updating offersIds for ${matchingProducts.length} products, variant: ${colorVariantName}, offerId: ${existingOffer.id}`,
  );
  await updateProductOffersIds(
    actor,
    matchingProducts,
    colorVariantName,
    existingOffer.id as string,
  );
};

export const updateSkuForMatchingProductsStep = async (params: {
  actor: Actor;
  matchingProducts: ProductWithId[];
  SKU: string;
  colorVariantName?: string;
}): Promise<void> => {
  const { actor, matchingProducts, SKU, colorVariantName } = params;

  if (matchingProducts.length === 0) {
    return;
  }
  if (!colorVariantName) {
    return;
  }

  for (const product of matchingProducts) {
    try {
      const currentSKU = product.SKU || {};
      const updatedSKU = {
        ...currentSKU,
        [colorVariantName]: SKU,
      };

      console.log(
        `🔄 Updating product ${product.id} SKU from:`,
        currentSKU,
        `to:`,
        updatedSKU,
      );

      await updateProduct(actor, product.id, {
        SKU: updatedSKU,
      });

      console.log(
        `✅ Updated product ${product.id} SKU for variant: ${colorVariantName} = ${SKU}`,
      );
    } catch (error) {
      console.error(`❌ Failed to update product ${product.id} SKU:`, error);
    }
  }
};

const updateProductOffersIds = async (
  actor: Actor,
  products: ProductWithId[],
  colorVariantName: string,
  offerId: string,
) => {
  console.log(
    `🏗️  Starting updateProductOffersIds: ${products.length} products, variant: ${colorVariantName}, offerId: ${offerId}`,
  );

  const uniqueProducts = products.filter(
    (product, index, self) =>
      self.findIndex((p) => p.id === product.id) === index,
  );

  if (uniqueProducts.length === 0) {
    console.log(`⚠️  No unique products found for updateProductOffersIds`);
    return;
  }

  if (uniqueProducts.length > 1) {
    console.log(
      `⚠️  Found ${uniqueProducts.length} duplicate products for colorVariant: ${colorVariantName}, removing duplicates`,
    );
  }

  for (const product of uniqueProducts) {
    try {
      let currentOffersIds = product.offersIds || {};

      if (currentOffersIds && typeof currentOffersIds === "object") {
        // Jeśli istnieją klucze AL1 lub AL2, znaczy to że mamy starą strukturę
        if ("AL1" in currentOffersIds || "AL2" in currentOffersIds) {
          console.log(
            `🧹 Cleaning old offersIds structure for product ${product.id}`,
          );
          currentOffersIds = {}; // Resetuj do pustego obiektu
        }
      }

      const updatedOffersIds = {
        ...currentOffersIds,
        [colorVariantName]: offerId,
      };

      console.log(
        `🔄 Updating product ${product.id} offersIds from:`,
        currentOffersIds,
        `to:`,
        updatedOffersIds,
      );

      await updateProduct(actor, product.id, {
        offersIds: updatedOffersIds,
      });

      console.log(
        `✅ Updated product ${product.id} offersIds for variant: ${colorVariantName} -> ${offerId}`,
      );
    } catch (error) {
      console.error(`❌ Failed to update product ${product.id}:`, error);
    }
  }
};
