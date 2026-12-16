import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { POST as jobRoute } from "@/app/api/jobs/background-actions/route";
import { getBundlesView } from "@/modules/bundles/server/queries";
import { startCheck } from "@/modules/bundles/server/service";
import type { Season } from "@/modules/catalog/schemas";
import type { Actor } from "@/server/auth/permissions";
import { readItems } from "@/server/background-actions/store";
import { addBundle } from "../../drivers/fakeBundles";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildCategory } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../../fixtures/seed";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis } from "../../support/redis";
import { callRouteWithRequest } from "../../support/route";

const anna: Actor = { kind: "user", userId: "anna", role: "VERIFIED" };
const DAY_MS = 86_400_000;
const SIZES = ["41", "42", "43", "44", "45"];

beforeEach(async () => {
  await flushRedis();
  await connectFakeAllegro();
});

let nextOfferId = 9_000_000;

function sell(id: string, name: string, categoryId: string): string {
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
async function seedModel(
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

async function deliverCheck(actionId: string) {
  const res = await callRouteWithRequest(
    jobRoute,
    signedQstashRequest("http://localhost:3000/api/jobs/background-actions", {
      kind: "item",
      actionId,
      type: "bundle-check",
      key: "check",
    }),
  );
  expect(res.status).toBe(200);
  return (await readItems(actionId))[0];
}

it("saves the proposals of a whole read and keeps them when the next read is incomplete", async () => {
  const winter: Season[] = ["jesień", "zima"];
  const fresh = await seedModel(
    "N1",
    { name: "półbuty", allegroId: "100", seasons: winter },
    1,
  );
  const boots = await seedModel(
    "T1",
    { name: "trzewiki", allegroId: "200", seasons: winter },
    60,
  );
  await seedModel(
    "S1",
    { name: "sneakersy", allegroId: "300", seasons: winter },
    60,
  );
  const slippers = await seedModel(
    "K1",
    { name: "kapcie", allegroId: "400", seasons: winter },
    60,
  );
  const insoles = sell("8000001", "Wkładki żelowe", "900");
  // Ours is displayed in the slippers, so they get nothing. The automatic one is in the new model.
  addBundle(fake.bundles, "USER", [slippers, boots]);
  addBundle(fake.bundles, "USER", [[insoles], boots]);
  const automatic = addBundle(fake.bundles, "ALLEGRO", [fresh, [insoles]]);

  const first = randomUUID();
  await startCheck(anna, { id: first, season: "zima", discardedEdits: [] });
  expect(await deliverCheck(first)).toMatchObject({ state: "succeeded" });

  const view = await getBundlesView(anna);
  const names = new Map(view.candidates.map((c) => [c.key, c.name]));
  expect(view.check).toMatchObject({
    id: first,
    season: "zima",
    brokenBundles: [],
  });
  expect(view.proposals.map((p) => p.model.name)).toEqual([
    "Norden N1",
    "Norden S1",
    "Norden T1",
  ]);
  const [proposal] = view.proposals;
  expect(proposal.list).toBe("new");
  // The boots are in two bundles and the slippers in one, so they come in this order.
  expect(
    proposal.slots.map((slot) => slot.modelKeys.map((key) => names.get(key))),
  ).toEqual([["Norden S1"], ["Norden K1"], ["Norden T1"]]);
  expect(proposal.parts.map((part) => part.offerIds)).toEqual([fresh]);
  expect(proposal.automaticBundles).toEqual([
    {
      id: automatic.id,
      with: "Wkładki żelowe",
      offerIds: fresh,
      deleted: false,
      otherModels: [],
    },
  ]);

  // The second page of the list of bundles fails in every attempt.
  fake.bundles.pageSize = 1;
  let listReads = 0;
  fake.bundles.fault = ({ method, id }) => {
    if (method !== "GET" || id !== null) return;
    listReads += 1;
    if (listReads % 2 === 0)
      return { carriedOut: false, reply: { status: 500, code: "E" } };
  };
  const second = randomUUID();
  await startCheck(anna, { id: second, season: "zima", discardedEdits: [] });
  let item = await deliverCheck(second);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    while (item.state === "retrying") {
      vi.setSystemTime(item.nextAttemptAt ?? 0);
      item = await deliverCheck(second);
    }
    expect(item).toMatchObject({
      state: "transient_error",
      reason: "Nie udało się pobrać wszystkich zestawów z Allegro",
    });
    expect(await getBundlesView(anna)).toEqual({
      ...view,
      checkState: expect.objectContaining({
        status: "failed",
        season: "zima",
      }),
    });
  } finally {
    vi.useRealTimers();
  }
});
