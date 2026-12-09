import { beforeAll, describe, expect, it } from "vitest";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";
import { searchStore } from "../../drivers/search";

type ShoeRoot = "obuwie męskie" | "obuwie damskie";

const indexed = [
  ["cat-search-stock", "Grupa S", "obuwie męskie", "prod-search-stock", "Sneakersy biegowe", "MarkaS", "2"],
  ["cat-search-empty", "Grupa Z", "obuwie męskie", "prod-search-empty", "Mokasyny puste", "MarkaZ", "0"],
  ["cat-search-men", "Grupa M", "obuwie męskie", "prod-search-men", "Trampki meskie model", "MarkaM", "1"],
  ["cat-search-women", "Grupa D", "obuwie damskie", "prod-search-women", "Trampki damskie model", "MarkaD", "1"],
  ["cat-rank-title", "Grupa K1", "obuwie męskie", "prod-rank-title", "Kalosze zielone", "MarkaK", "1"],
  ["cat-rank-brand", "Grupa K2", "obuwie męskie", "prod-rank-brand", "Sandaly letnie", "Kalosze", "1"],
] as const;

async function seedIndexed(
  categoryId: string,
  categoryName: string,
  rootCategory: ShoeRoot,
  productId: string,
  title: string,
  brand: string,
  availability: string,
): Promise<void> {
  const offerId = `offer-${productId}`;
  await seedCategory(
    buildCategory({ id: categoryId, name: categoryName, rootCategory, allegroCategoryId: categoryId }),
  );
  await seedOffer(
    buildOffer({
      id: offerId,
      productId,
      title,
      colorVariantName: "czarny",
      availability: { "42": { value: availability } },
    }),
  );
  await seedProduct(
    buildProduct({
      id: productId,
      brand,
      categoryId,
      rootCategory,
      manufacturerCode: productId,
      colorVariants: [{ color: "czarny" }],
      offersIds: { czarny: offerId },
    }),
  );
}

describe("wyszukiwarka sklepu", () => {
  beforeAll(async () => {
    for (const [categoryId, categoryName, rootCategory, productId, title, brand, availability] of indexed) {
      await seedIndexed(categoryId, categoryName, rootCategory, productId, title, brand, availability);
    }
  });

  it("oferta DTC ze stanem wchodzi do wyszukiwarki, a oferta bez stanu pozostaje poza wynikami", async () => {
    const stocked = await searchStore("sneakersy");
    expect(stocked.map((hit) => hit.id)).toContain("prod-search-stock");
    expect(stocked.every((hit) => hit.isActive)).toBe(true);

    const empty = await searchStore("mokasyny");
    expect(empty.map((hit) => hit.id)).not.toContain("prod-search-empty");
  });

  it("wyszukiwarka ogranicza wyniki do wybranej płci", async () => {
    const men = await searchStore("trampki", { plec: "meskie" });
    expect(men.map((hit) => hit.id)).toContain("prod-search-men");
    expect(men.map((hit) => hit.id)).not.toContain("prod-search-women");
    expect(men.every((hit) => hit.rootCategory === "obuwie męskie")).toBe(true);
  });

  it("dopasowanie tytułu rankuje produkt wyżej niż dopasowanie samej marki", async () => {
    const hits = await searchStore("kalosze");
    const title = hits.find((hit) => hit.id === "prod-rank-title");
    const brand = hits.find((hit) => hit.id === "prod-rank-brand");
    expect(title).toBeDefined();
    expect(brand).toBeDefined();
    expect(title!.score).toBeGreaterThan(brand!.score);
  });
});
