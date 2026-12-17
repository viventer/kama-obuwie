import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { POST as jobRoute } from "@/app/api/jobs/background-actions/route";
import { getBundlesView } from "@/modules/bundles/server/queries";
import {
  startCheck,
  startPublish,
  updateProposal,
} from "@/modules/bundles/server/service";
import type { Season } from "@/modules/catalog/schemas";
import type { Actor } from "@/server/auth/permissions";
import { readItems, readSummary } from "@/server/background-actions/store";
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

/** Every attempt of a check whose read fails: the item and the view after the last one. */
async function deliverFailingCheck(actionId: string) {
  let item = await deliverCheck(actionId);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    while (item.state === "retrying") {
      vi.setSystemTime(item.nextAttemptAt ?? 0);
      item = await deliverCheck(actionId);
    }
    return { item, view: await getBundlesView(anna) };
  } finally {
    vi.useRealTimers();
  }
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
  const failed = {
    state: "transient_error",
    reason: "Nie udało się pobrać wszystkich zestawów z Allegro",
  };
  const unchanged = (proposals = view.proposals) => ({
    ...view,
    proposals,
    checkState: expect.objectContaining({ status: "failed", season: "zima" }),
  });
  const afterBundles = await deliverFailingCheck(second);
  expect(afterBundles.item).toMatchObject(failed);
  expect(afterBundles.view).toEqual(unchanged());

  // Somebody else corrects the new model: a check that would drop it without consent does not start.
  fake.bundles.fault = () => undefined;
  const [own, ...rest] = view.proposals;
  const slots = own.slots
    .slice(0, 2)
    .map(({ modelKeys }) => ({ modelKeys: [...modelKeys] }));
  const change = { checkId: first, key: own.key, slots };
  const edited = await updateProposal(anna, { ...change, version: 1 });
  for (const discardedEdits of [[], [{ key: own.key, version: 1 }]])
    await expect(
      startCheck(anna, { id: randomUUID(), season: "zima", discardedEdits }),
    ).rejects.toThrow("Ktoś poprawił w międzyczasie: Norden N1.");

  // With the consent it starts and closes the failed one. The list of offers does not add up, so it fails too.
  fake.promotions.offersTotalExtra = 1;
  const third = randomUUID();
  await startCheck(anna, {
    id: third,
    season: "zima",
    // An entry too many does not matter.
    discardedEdits: [
      { key: own.key, version: edited.version },
      { key: rest[0].key, version: 9 },
    ],
  });
  expect((await readSummary(second))?.state).toBe("resolved");
  expect((await getBundlesView(anna)).checkState).toEqual({
    status: "running",
  });
  const afterOffers = await deliverFailingCheck(third);
  expect(afterOffers.item).toMatchObject(failed);
  expect(afterOffers.view).toEqual(unchanged([edited, ...rest]));

  // A refused login is named: "Spróbuj ponownie" alone would not help.
  fake.promotions.offersTotalExtra = 0;
  fake.bundles.fault = () => ({
    carriedOut: false,
    reply: { status: 401, code: "E" },
  });
  const fourth = randomUUID();
  await startCheck(anna, {
    id: fourth,
    season: "zima",
    discardedEdits: [{ key: own.key, version: edited.version }],
  });
  expect((await deliverFailingCheck(fourth)).item.reason).toBe(
    "Allegro odrzuciło logowanie panelu. Sprawdź połączenie z Allegro.",
  );
  fake.bundles.fault = () => undefined;

  // While the model is being published, neither it nor the whole list can change.
  await startPublish(anna, {
    id: randomUUID(),
    checkId: first,
    proposals: [{ key: own.key, version: edited.version }],
  });
  await expect(
    updateProposal(anna, { ...change, version: edited.version }),
  ).rejects.toThrow("właśnie publikowana");
  await expect(
    startCheck(anna, {
      id: randomUUID(),
      season: "zima",
      discardedEdits: [{ key: own.key, version: edited.version }],
    }),
  ).rejects.toThrow("Trwa publikacja");
});
