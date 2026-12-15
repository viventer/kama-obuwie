import { expect, it } from "vitest";
import { findSimilarProducts } from "@/modules/catalog/server/queries";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { isolateTests } from "../../support/intTests";

const actor: Actor = { kind: "user", userId: "anna", role: "VERIFIED" };

isolateTests();

/** Written one after another, so a later product is a newer one. */
async function product(name: string, brand: string, categoryId = "sandals") {
  await adminDB
    .collection("offers")
    .doc(`offer-${name}`)
    .set(buildOffer({ title: `Tytuł ${name}` }));
  await adminDB
    .collection("products")
    .doc(name)
    .set(
      buildProduct({
        brand,
        categoryId,
        offersIds: { czarny: `offer-${name}` },
        description: [
          {
            elementsTypes: ["text", "image"],
            elements: [
              {
                content: `<h2>Opis&nbsp;${name}</h2><p>Wygodne <b>buty</b></p>`,
              },
              { image: "https://example.invalid/1.jpg" },
            ],
          },
        ],
      }),
    );
}

it("gives the newest products of the brand and category, filled with the category, without prices (K18)", async () => {
  await product("a1", "Alfa");
  await product("a2", "Alfa");
  for (const name of ["b1", "b2", "b3", "b4", "b5", "b6"])
    await product(name, "Beta");
  await product("other", "Alfa", "boots");
  // A draft has no offer, so no title to learn from.
  await adminDB
    .collection("products")
    .doc("draft")
    .set(buildProduct({ brand: "Alfa", categoryId: "sandals" }));

  const titles = async (brand?: string) =>
    (await findSimilarProducts(actor, { categoryId: "sandals", brand })).map(
      ({ title }) => title.replace("Tytuł ", ""),
    );
  expect({
    fewOfBrand: await titles("alfa "),
    manyOfBrand: await titles("Beta"),
    noBrand: await titles(),
  }).toEqual({
    fewOfBrand: ["a2", "a1", "b6", "b5", "b4"],
    manyOfBrand: ["b6", "b5", "b4", "b3", "b2"],
    noBrand: ["b6", "b5", "b4", "b3", "b2"],
  });
  expect(
    (
      await findSimilarProducts(actor, { categoryId: "boots", brand: "Alfa" })
    )[0],
  ).toEqual({
    title: "Tytuł other",
    description: ["Opis other Wygodne buty"],
  });
});
