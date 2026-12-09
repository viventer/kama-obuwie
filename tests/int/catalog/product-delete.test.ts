import { describe, expect, it } from "vitest";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";
import { knownBug } from "../../support/known-bug";
import { deleteStoreProduct, listStoreCategory, readStoreProduct } from "../../drivers/catalog";
import { offersForProduct } from "../../drivers/offers";

describe("usuwanie produktu", () => {
  knownBug("B12", "usunięcie produktu nie zostawia ofert wskazujących na nieistniejący produkt", async () => {
    const categoryId = "cat-b12";
    const productId = "prod-b12";
    const offerId = "offer-b12";

    await seedCategory(
      buildCategory({
        id: categoryId,
        name: "Trzewiki",
        rootCategory: "obuwie męskie",
        allegroCategoryId: "1002",
      }),
    );
    await seedOffer(
      buildOffer({
        id: offerId,
        productId,
        title: "Trzewiki do usunięcia",
        colorVariantName: "czarny",
      }),
    );
    await seedProduct(
      buildProduct({
        id: productId,
        categoryId,
        rootCategory: "obuwie męskie",
        manufacturerCode: "B12-1",
        colorVariants: [{ color: "czarny" }],
        editedPhotos: [{ colorVariantName: "czarny", filePath: "products/b12.jpg" }],
        offersIds: { czarny: offerId },
      }),
    );

    const deleted = await deleteStoreProduct(productId);
    if (deleted.status !== 200) {
      throw new Error(`DELETE /api/products/${productId} zwrócił ${deleted.status}`);
    }

    const page = await readStoreProduct(productId);
    expect(page).toBeNull();
    const listing = await listStoreCategory(categoryId);
    expect(listing.map((row) => row.id)).not.toContain(productId);
    expect(await offersForProduct(productId)).toEqual([]);
  });
});
