import type { Season } from "@/modules/catalog/schemas";
import { buildCategory } from "../fixtures/category";
import { buildOffer } from "../fixtures/offer";
import { buildProduct } from "../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../fixtures/seed";
import { fake } from "./fakeServices";

const DAY_MS = 86_400_000;
const SIZES = ["41", "42", "43", "44", "45"];

let nextOfferId = 9_000_000;

/** An active offer on Allegro. Returns its id. */
export function sell(id: string, name: string, categoryId: string): string {
  fake.promotions.offers.push({
    id,
    name,
    category: { id: categoryId },
    stock: { available: 4 },
    publication: { status: "ACTIVE" },
  });
  return id;
}

/** A model of one colour with an active offer in every size. Returns the ids of the offers. */
export async function seedModel(
  code: string,
  category: { name: string; allegroId: string; seasons: Season[] },
  daysOld: number,
): Promise<string[]> {
  const categoryId = await seedCategory(
    buildCategory({
      name: category.name,
      allegroCategoryId: category.allegroId,
      seasons: category.seasons,
    }),
  );
  const offers = SIZES.map((size) => {
    nextOfferId += 1;
    return [size, String(nextOfferId)] as const;
  });
  await seedOffer(
    buildOffer({
      productId: await seedProduct(
        buildProduct({
          brand: "Norden",
          manufacturerCode: code,
          categoryId,
        }),
      ),
      signature: `Norden ${code} czarny`,
      createdAt: new Date(Date.now() - daysOld * DAY_MS).toISOString(),
      availability: Object.fromEntries(
        SIZES.map((size) => [size, { value: "4" }]),
      ),
      allegroOffersIds: { AL1: Object.fromEntries(offers) },
    }),
  );
  return offers.map(([size, id]) =>
    sell(id, `Norden ${code} ${size}`, category.allegroId),
  );
}
