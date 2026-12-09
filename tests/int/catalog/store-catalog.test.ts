import { beforeAll, describe, expect, it } from "vitest";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";
import { listStoreCategory, readStoreCategory, readStoreProduct } from "../../drivers/catalog";

const categoryId = "cat-store";
const stockedProductId = "prod-stock";
const stockedOfferId = "offer-stock";
const emptyProductId = "prod-empty";
const emptyOfferId = "offer-empty";

describe("katalog sklepu", () => {
  beforeAll(async () => {
    await seedCategory(
      buildCategory({
        id: categoryId,
        name: "Sneakersy",
        rootCategory: "obuwie męskie",
        allegroCategoryId: "1001",
      }),
    );
    await seedOffer(
      buildOffer({
        id: stockedOfferId,
        productId: stockedProductId,
        title: "Sneakersy ze stanem",
        colorVariantName: "czarny",
        sellingPrices: { DTC: "199.00" },
        initialSellingPrices: { DTC: "199.00" },
        availability: { "38": { value: "2" } },
      }),
    );
    await seedOffer(
      buildOffer({
        id: emptyOfferId,
        productId: emptyProductId,
        title: "Sneakersy bez stanu",
        colorVariantName: "czarny",
        availability: { "38": { value: "0" } },
      }),
    );
    const productBase = {
      categoryId,
      rootCategory: "obuwie męskie" as const,
      colorVariants: [{ color: "czarny" }],
      editedPhotos: [{ colorVariantName: "czarny", filePath: "products/test.jpg" }],
    };
    await seedProduct(
      buildProduct({
        ...productBase,
        id: stockedProductId,
        manufacturerCode: "ST-199",
        offersIds: { czarny: stockedOfferId },
      }),
    );
    await seedProduct(
      buildProduct({
        ...productBase,
        id: emptyProductId,
        manufacturerCode: "ST-000",
        offersIds: { czarny: emptyOfferId },
      }),
    );
  });

  it("zapisany produkt i jego kategoria wracają w odczycie katalogu sklepu", async () => {
    const category = await readStoreCategory(categoryId);
    expect(category).toEqual({ id: categoryId, name: "Sneakersy", rootCategory: "obuwie męskie" });

    const listing = await listStoreCategory(categoryId);
    expect(listing).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: stockedProductId,
          categoryId,
          colorVariantName: "czarny",
          price: "199.00",
          isActive: true,
        }),
      ]),
    );

    const page = await readStoreProduct(stockedProductId);
    expect(page).toEqual({
      productId: stockedProductId,
      manufacturerCode: "ST-199",
      categoryId,
      categoryName: "Sneakersy",
      rootCategory: "obuwie męskie",
    });
  });

  it("oferta DTC ze stanem wchodzi do listingu sklepu, a oferta bez stanu pozostaje nieaktywna", async () => {
    const listing = await listStoreCategory(categoryId);
    const visible = listing.filter((row) => row.isActive).map((row) => row.id);
    expect(visible).toContain(stockedProductId);
    expect(visible).not.toContain(emptyProductId);
    expect(listing.find((row) => row.id === emptyProductId)?.isActive).toBe(false);
  });
});
