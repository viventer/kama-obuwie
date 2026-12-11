import { beforeAll, expect, it } from "vitest";
import { searchStore } from "../../drivers/search";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";

const rows = [
  {
    id: "prod-search-stock",
    root: "obuwie męskie",
    title: "Sneakersy biegowe",
    stock: "2",
  },
  {
    id: "prod-search-empty",
    root: "obuwie męskie",
    title: "Mokasyny puste",
    stock: "0",
  },
  {
    id: "prod-search-men",
    root: "obuwie męskie",
    title: "Trampki meskie model",
    stock: "1",
  },
  {
    id: "prod-search-women",
    root: "obuwie damskie",
    title: "Trampki damskie model",
    stock: "1",
  },
] as const;

beforeAll(async () => {
  for (const { id, root, title, stock } of rows) {
    const offerId = `offer-${id}`;
    await seedCategory(
      buildCategory({
        id: `cat-${id}`,
        name: `Grupa ${id}`,
        rootCategory: root,
        allegroCategoryId: id,
      }),
    );
    await seedOffer(
      buildOffer({
        id: offerId,
        productId: id,
        title,
        colorVariantName: "czarny",
        availability: { "42": { value: stock } },
      }),
    );
    await seedProduct(
      buildProduct({
        id,
        brand: "Marka",
        categoryId: `cat-${id}`,
        rootCategory: root,
        manufacturerCode: id,
        colorVariants: [{ color: "czarny" }],
        offersIds: { czarny: offerId },
      }),
    );
  }
});

it("a DTC offer with stock is searchable and one without stock is left out", async () => {
  const stocked = await searchStore("sneakersy");
  expect(stocked.map((hit) => hit.id)).toContain("prod-search-stock");
  expect(stocked.every((hit) => hit.isActive)).toBe(true);
  expect((await searchStore("mokasyny")).map((hit) => hit.id)).not.toContain(
    "prod-search-empty",
  );
});

it("the gender filter limits the results", async () => {
  const men = await searchStore("trampki", { plec: "meskie" });
  expect(men.map((hit) => hit.id)).toContain("prod-search-men");
  expect(men.map((hit) => hit.id)).not.toContain("prod-search-women");
  expect(men.every((hit) => hit.rootCategory === "obuwie męskie")).toBe(true);
});
