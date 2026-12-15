import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import type { PromotionColour } from "@/modules/promotions/schemas";

/**
 * Three colours for the highlights page, all new and with orders, so the rules propose each of them. Their Allegro
 * offers do not exist: switching a highlight on never reaches a paid request, Allegro refuses the unknown offer.
 */
export const PROMO_MODELS = [
  "E2ePromo A1",
  "E2ePromo B2",
  "E2ePromo C3",
] as const;

const warsawDay = (daysAgo: number): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(
    new Date(Date.now() - daysAgo * 86_400_000),
  );

const sizesOf = (colourIndex: number): PromotionColour["sizes"] =>
  ["41", "42", "43", "44"].map((size, index) => ({
    // 15 digits starting with 99999: not an id that Allegro hands out.
    offerId: `9999999999${colourIndex}${index}001`,
    size,
    pairs: 3,
    orders: size === "42" ? 2 : 0,
    visits: 40,
    watchers: 3,
    highlighted: false,
  }));

const colours = (): PromotionColour[] =>
  PROMO_MODELS.map((model, index) => ({
    id: `e2e-promo-colour-${index + 1}`,
    model,
    name: "Półbuty męskie",
    colour: ["czarny", "brązowy", "szary"][index] ?? "czarny",
    imageUrl: null,
    category: { rootCategory: "obuwie męskie", name: "półbuty" },
    createdOn: warsawDay(3),
    orders: 2,
    visits: 160,
    highlight: null,
    sizes: sizesOf(index + 1),
  }));

/**
 * The data of the page as a complete refresh from Allegro leaves it: parts `<setId>_<n>` and the pointer `current`
 * (the shape of `src/modules/promotions/server/snapshot.ts`; check it when that file changes).
 */
export async function seedPromotionSnapshot(db: Firestore): Promise<void> {
  const setId = randomUUID();
  const all = colours();
  const collection = db.collection("promotionSnapshots");
  await collection
    .doc(`${setId}_0`)
    .set({ setId, index: 0, colours: JSON.stringify(all) });
  await collection.doc("current").set({
    setId,
    fetchedAt: new Date().toISOString(),
    parts: 1,
    previousSetIds: [],
    billingAccess: true,
    renewals: [],
    activeOffers: all.flatMap((colour) => colour.sizes).length,
    unlinkedOffers: 0,
  });
  console.log(`seed promotionSnapshots: ${all.length} colours`);
}
