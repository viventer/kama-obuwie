/**
 * Puts proposals of shoe bundles in the stack's Redis, as a check would leave them, for the E2E of the page. Only the app
 * container reaches Redis, so this runs there:
 *
 *   node --env-file=.env.local --conditions=react-server --import tsx tests/e2e/support/bundles.ts <author uid>
 *
 * Allegro does not know the offers, so publishing is refused before anything there changes.
 */
import { randomUUID } from "node:crypto";
import { getPolandDateString } from "@/lib/datetime";
import { assertDevStackIsIsolated } from "@/lib/devStackGuard";
import type { BundleCategory, Candidate } from "@/modules/bundles/schemas";
import { readBundles, replaceBundles } from "@/modules/bundles/server/store";
import { BUNDLE_MODELS } from "./bundle-models";

function refuseOutsideE2eStack(): void {
  if (process.env.DEV_STACK !== "1")
    throw new Error("Refusing: run it in the app container of a dev stack.");
  assertDevStackIsIsolated();
  const database = process.env.FIRESTORE_DATABASE_ID ?? "";
  if (!/^e2e-[a-z0-9-]+$/.test(database))
    throw new Error(
      `Refusing: the stack database must match ^e2e- (got: ${database || "(default)"}).`,
    );
}

const category = (name: string, number: number): BundleCategory => ({
  id: `e2e-category-bundle-${number}`,
  name,
  rootCategory: "obuwie męskie",
  allegroCategoryId: `99000${number}`,
  seasons: ["wiosna", "lato", "jesień", "zima"],
});

const SIZES = ["41", "42", "43"];

function model(
  number: number,
  name: string,
  itsCategory: BundleCategory,
): Candidate {
  return {
    key: `m${number.toString(16).padStart(16, "0")}`,
    name,
    category: itsCategory,
    imageUrl: null,
    sizes: SIZES,
    colours: [
      {
        name: "czarny",
        offers: SIZES.map((size, index) => ({
          // 15 digits starting with 99999: not an id that Allegro hands out.
          offerId: `999998888${number}0${index}001`,
          size,
          pairs: 6,
        })),
      },
    ],
    listedOn: null,
    bundleCount: 0,
  };
}

async function main(): Promise<void> {
  refuseOutsideE2eStack();
  const [authorId] = process.argv.slice(2);
  if (!authorId) throw new Error("Usage: bundles.ts <author uid>");

  const newModel = model(1, BUNDLE_MODELS.new, category("półbuty", 1));
  const boots = model(2, BUNDLE_MODELS.boots, category("trzewiki", 2));
  const sneakers = category("sneakersy", 3);
  const first = model(3, BUNDLE_MODELS.sneakers, sneakers);
  const second = model(4, BUNDLE_MODELS.otherSneakers, sneakers);
  const offerIds = (item: Candidate) =>
    item.colours.flatMap((colour) => colour.offers.map((o) => o.offerId));
  const { bundleCount: _, ...rest } = newModel;
  // Listed today: a saved correction sorts the proposal into its tab again, by this date.
  const proposalModel = { ...rest, listedOn: getPolandDateString() };

  const before = await readBundles();
  const replaced = await replaceBundles({
    check: {
      // A new id in every run: failures of an earlier run are older than this check and are not shown.
      id: randomUUID(),
      season: "zima",
      by: { id: authorId, name: "E2E Admin" },
      finishedAt: new Date().toISOString(),
      categoriesWithoutSeason: [],
      modelsWithoutCategory: 0,
      brokenBundles: [],
    },
    previousCheckId: before?.check.id ?? null,
    proposals: [
      {
        key: newModel.key,
        list: "new",
        model: proposalModel,
        coveredOffers: [],
        slots: [boots, first].map((item) => ({
          category: item.category,
          modelKeys: [item.key],
          offerIds: offerIds(item),
        })),
        automaticBundles: [],
        parts: [
          {
            number: 1,
            colours: ["czarny"],
            offerIds: offerIds(newModel),
          },
        ],
      },
    ],
    candidates: [newModel, boots, first, second],
  });
  if (!replaced) throw new Error("A newer check is in Redis.");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : "Failed.");
    process.exit(1);
  },
);
