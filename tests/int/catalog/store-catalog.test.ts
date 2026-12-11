import { expect, it } from "vitest";
import { getCategoryListingData } from "@/modules/storefront/server/queries";
import {
  listStoreCategory,
  readStoreCategory,
  readStoreProduct,
} from "../../drivers/catalog";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";

it("a DTC offer with stock is listed and has a product page, while one without stock stays inactive", async () => {
  const categoryId = "cat-store";
  await seedCategory(
    buildCategory({
      id: categoryId,
      name: "Sneakersy",
      rootCategory: "obuwie męskie",
      allegroCategoryId: "1001",
    }),
  );
  for (const [productId, code, stock] of [
    ["prod-stock", "ST-199", "2"],
    ["prod-empty", "ST-000", "0"],
  ] as const) {
    const offerId = `offer-${productId}`;
    await seedOffer(
      buildOffer({
        id: offerId,
        productId,
        title: `Sneakersy ${code}`,
        colorVariantName: "czarny",
        availability: { "38": { value: stock } },
      }),
    );
    await seedProduct(
      buildProduct({
        id: productId,
        categoryId,
        rootCategory: "obuwie męskie",
        manufacturerCode: code,
        colorVariants: [{ color: "czarny" }],
        editedPhotos: [
          { colorVariantName: "czarny", filePath: "products/test.jpg" },
        ],
        offersIds: { czarny: offerId },
      }),
    );
  }

  expect(await readStoreCategory(categoryId)).toEqual({
    id: categoryId,
    name: "Sneakersy",
    rootCategory: "obuwie męskie",
  });
  const listing = await listStoreCategory(categoryId);
  expect(listing.find((row) => row.id === "prod-stock")).toMatchObject({
    categoryId,
    colorVariantName: "czarny",
    price: "199.00",
    isActive: true,
  });
  expect(listing.find((row) => row.id === "prod-empty")?.isActive).toBe(false);

  const page = await getCategoryListingData(categoryId);
  expect(page?.products.map((row) => row.id)).toEqual(["prod-stock"]);
  expect(page?.isEmpty).toBe(false);
  expect(await getCategoryListingData("no-such-category")).toBeNull();
  expect(await readStoreProduct("prod-stock")).toEqual({
    productId: "prod-stock",
    manufacturerCode: "ST-199",
    categoryId,
    categoryName: "Sneakersy",
    rootCategory: "obuwie męskie",
  });
});
