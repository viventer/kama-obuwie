import { expect } from "vitest";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";
import { knownBug } from "../../support/known-bug";
import {
  deleteStoreProduct,
  listStoreCategory,
  readStoreProduct,
} from "../../drivers/catalog";
import { offersForProduct } from "../../drivers/offers";

knownBug(
  "B12",
  "deleting a product leaves no offers pointing at it",
  async () => {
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
        title: "Trzewiki to delete",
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
        editedPhotos: [
          { colorVariantName: "czarny", filePath: "products/b12.jpg" },
        ],
        offersIds: { czarny: offerId },
      }),
    );

    const deleted = await deleteStoreProduct(productId);
    if (deleted.status !== 200)
      throw new Error(
        `DELETE /api/products/${productId} returned ${deleted.status}`,
      );

    expect(await readStoreProduct(productId)).toBeNull();
    expect(
      (await listStoreCategory(categoryId)).map((row) => row.id),
    ).not.toContain(productId);
    expect(await offersForProduct(productId)).toEqual([]);
  },
);
