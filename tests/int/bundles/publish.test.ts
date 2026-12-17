import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateAllegroTokenCacheInternal } from "@/integrations/allegro/tokenCache";
import {
  handleJob,
  resolveWarning,
  retryItems,
} from "@/modules/background-actions/server/service";
import { bundlesViews } from "@/modules/bundles/fixtures";
import {
  type Proposal,
  partItemKey,
  proposalHref,
} from "@/modules/bundles/schemas";
import {
  checkOperation,
  publishOperation,
  startPublish,
} from "@/modules/bundles/server/service";
import {
  markAutomaticBundleDeleted,
  readBundles,
  replaceBundles,
  saveProposal,
} from "@/modules/bundles/server/store";
import type { Actor } from "@/server/auth/permissions";
import { startBackgroundAction } from "@/server/background-actions/service";
import { readItems } from "@/server/background-actions/store";
import type { ActionItem } from "@/server/background-actions/types";
import { adminDB } from "@/server/firebase";
import {
  addBundle,
  type BundleFault,
  type BundleRequest,
  type FakeBundle,
} from "../../drivers/fakeBundles";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { flushRedis, testRedis } from "../../support/redis";

const MINUTE = 60_000;
const NOTHING = "Niczego nie zmieniliśmy.";
const MAYBE_DELETED =
  "Nie wiadomo, czy automatyczny zestaw Allegro jest już usunięty, więc model może nie mieć teraz żadnego zestawu.";
const NONE_LEFT =
  "Automatyczny zestaw Allegro jest już usunięty, więc model nie ma teraz żadnego zestawu.";
const MAYBE_NONE_LEFT =
  "Automatyczny zestaw Allegro jest już usunięty, a nowego nie udało się potwierdzić, więc model może nie mieć teraz żadnego zestawu.";
const LOST_AFTER: BundleFault = { carriedOut: true, reply: "lost" };
const refuse = (status: number, userMessage = "refused"): BundleFault => ({
  carriedOut: false,
  reply: { status, code: "ERROR", userMessage },
});

const { check, proposals, candidates } = bundlesViews.ready;
if (!check) throw new Error("The fixture has no check");
const summary = check;
const named = (name: string): Proposal => {
  const found = proposals.find(({ model }) => model.name === name);
  if (!found) throw new Error(`No proposal ${name}`);
  return found;
};
/** Three colours, an automatic bundle displayed in all of them, four more categories. */
const norvik = named("Norvik 415");
/** Two parts. */
const pikolo = named("Pikolo 77");
/** Without an automatic bundle. */
const domisia = named("Domisia 118");

let anna: Actor;
let clockOffset = 0;

beforeEach(async () => {
  await flushRedis();
  invalidateAllegroTokenCacheInternal();
  await connectFakeAllegro();
  const userId = `user-${randomUUID()}`;
  await adminDB.collection("users").doc(userId).set({ firstName: "Anna" });
  anna = { kind: "user", userId, role: "VERIFIED" };
});

afterEach(() => {
  clockOffset = 0;
  vi.restoreAllMocks();
});

/** Moves the clock, which keeps running: the fake frees the offers of a deleted bundle by it. */
function moveClock(ms: number): void {
  clockOffset += ms;
  vi.spyOn(Date, "now").mockImplementation(
    () => Math.floor(performance.timeOrigin + performance.now()) + clockOffset,
  );
}

// ---------- The state before publishing ----------

/** Every shoe of the fixtures, active on Allegro. */
function seedOffers(): void {
  for (const model of [...candidates, ...proposals.map((p) => p.model)])
    for (const colour of model.colours)
      for (const { offerId, pairs, size } of colour.offers)
        fake.promotions.offers.push({
          id: offerId,
          name: `${model.name} ${size} on Allegro`,
          category: { id: model.category.allegroCategoryId },
          stock: { available: pairs },
          publication: { status: "ACTIVE" },
        });
}

const offer = (id: string): Record<string, unknown> => {
  const found = fake.promotions.offers.find((item) => item.id === id);
  if (!found) throw new Error(`No offer ${id}`);
  return found;
};
const sellOut = (...ids: string[]) => {
  for (const id of ids) offer(id).stock = { available: 0 };
};
const end = (id: string) => {
  offer(id).publication = { status: "ENDED" };
};
const forget = (...ids: string[]) => {
  fake.promotions.offers = fake.promotions.offers.filter(
    ({ id }) => !ids.includes(String(id)),
  );
};
const sameProduct = (...ids: string[]) => {
  for (const id of ids)
    fake.allegroOffers.set(id, {
      productSet: [{ product: { id: "product-1" } }],
    });
};

async function newCheck(
  items: Proposal[],
  previousCheckId: string | null = null,
): Promise<string> {
  const id = randomUUID();
  expect(
    await replaceBundles({
      check: {
        ...summary,
        id,
        finishedAt: new Date(Date.now() - MINUTE).toISOString(),
      },
      previousCheckId,
      proposals: items,
      candidates,
    }),
  ).toBe(true);
  return id;
}

const accessory = () => ["17999999999"];

/** An automatic bundle displayed in these offers, and the proposal that announces its delete. */
function withAutomatic(
  proposal: Proposal,
  offerIds = proposal.parts.flatMap((part) => part.offerIds),
): { proposal: Proposal; bundle: FakeBundle } {
  const bundle = addBundle(fake.bundles, "ALLEGRO", [offerIds, accessory()]);
  return {
    bundle,
    proposal: {
      ...proposal,
      automaticBundles: [
        ...proposal.automaticBundles.filter(({ id }) =>
          fake.bundles.all.has(id),
        ),
        {
          id: bundle.id,
          with: "pasta do butów",
          offerIds,
          deleted: false,
          otherModels: [],
        },
      ],
    },
  };
}

// ---------- Publishing ----------

async function start(checkId: string, ...items: Proposal[]): Promise<string> {
  const { id } = await startPublish(anna, {
    id: randomUUID(),
    checkId,
    proposals: items.map(({ key, version }) => ({ key, version })),
  });
  return id;
}

/** QStash is a closed port in int tests, so the tests deliver the messages. */
async function deliver(
  actionId: string,
  { key }: Proposal,
  part = 1,
): Promise<ActionItem> {
  const itemKey = partItemKey(key, part);
  await handleJob({
    kind: "item",
    actionId,
    type: publishOperation.type,
    key: itemKey,
  });
  const found = (await readItems(actionId)).find(
    (item) => item.key === itemKey,
  );
  if (!found) throw new Error(`No item ${itemKey}`);
  return found;
}

const sent = (method: BundleRequest["method"]) =>
  fake.requests.filter(
    (request) =>
      request.method === method &&
      request.url.startsWith("/sale/flexible-bundles"),
  );
const ours = () =>
  [...fake.bundles.all.values()].filter(
    ({ createdBy }) => createdBy === "USER",
  );
const idsOf = (bundle: FakeBundle) =>
  bundle.slots.map((slot) => slot.offers.map(({ id }) => id));
const contentOf = ({ parts, slots }: Proposal, part = 0) => [
  parts[part].offerIds,
  ...slots.map(({ offerIds }) => offerIds),
];
const stored = async ({ key }: Proposal) =>
  (await readBundles())?.proposals.get(key);

/** Breaks the given requests in order; the ones after them work. */
function breakRequests(
  faults: [BundleRequest["method"], BundleFault][],
): typeof fake.bundles.fault {
  const left = [...faults];
  return ({ method }) => {
    const index = left.findIndex(([wanted]) => wanted === method);
    return index < 0 ? undefined : left.splice(index, 1)[0][1];
  };
}

describe("before anything is deleted", () => {
  it("refuses in every case of the spec without a single DELETE, and says that nothing changed", async () => {
    const [entry] = norvik.parts[0].offerIds;
    const [boots, , slippers] = norvik.slots.map((slot) => slot.offerIds);
    type Context = { proposal: Proposal; bundle: FakeBundle; checkId: string };
    const cases: {
      name: string;
      /** Changes the proposal before the check is saved. */
      change?: (proposal: Proposal) => Proposal;
      /** Before the automatic bundle of the proposal exists, so it is older. */
      before?: () => void;
      break?: (context: Context) => unknown;
      reason: RegExp;
    }[] = [
      {
        name: "ours is displayed in one size",
        before: () => addBundle(fake.bundles, "USER", [[entry], boots]),
        reason: /już Wasz zestaw/,
      },
      {
        name: "the confirmed id is a bundle of the seller",
        break: ({ bundle }) => {
          bundle.createdBy = "USER";
        },
        reason: /już Wasz zestaw/,
      },
      {
        name: "an automatic one that was not confirmed",
        before: () => addBundle(fake.bundles, "ALLEGRO", [[entry], boots]),
        reason: /nie było w potwierdzeniu/,
      },
      {
        name: "a confirmed one that was deleted and is there anyway",
        break: ({ checkId, proposal, bundle }) =>
          markAutomaticBundleDeleted(checkId, proposal.key, bundle.id),
        reason: /nie było w potwierdzeniu/,
      },
      {
        name: "the new model is sold out",
        break: () => sellOut(...norvik.parts[0].offerIds),
        reason: /Wszystkie rozmiary „Norvik 415”/,
      },
      {
        name: "a whole category is gone, four are left",
        break: () => {
          sellOut(...slippers.slice(1));
          end(slippers[0]);
        },
        reason: /Cała kategoria „Kapcie” jest wyprzedana/,
      },
      {
        name: "three categories of the panel are two on Allegro",
        change: (proposal) => ({
          ...proposal,
          slots: [proposal.slots[0], proposal.slots[2]],
        }),
        break: () => {
          for (const id of slippers)
            offer(id).category = offer(boots[0]).category;
        },
        reason: /Za mało kategorii w zestawie: 2 z 3/,
      },
      {
        name: "two categories of Allegro in a slot",
        break: () => {
          offer(slippers[1]).category = { id: "1" };
        },
        reason:
          /„Domisia 340 czarny 42”: w Allegro ta oferta ma inną kategorię/,
      },
      {
        name: "one offer twice",
        change: (proposal) => ({
          ...proposal,
          slots: proposal.slots.map((slot, index) =>
            index === 0 ? { ...slot, offerIds: [...boots, boots[0]] } : slot,
          ),
        }),
        reason: /„Norvik 812 czarny 41”: oferta może być w zestawie tylko raz/,
      },
      {
        name: "two offers of one product in different slots",
        break: () => sameProduct(boots[0], slippers[0]),
        reason:
          /Oferty „Norvik 812 czarny 41” i „Domisia 340 czarny 41” mają w Allegro ten sam produkt/,
      },
      {
        name: "another check before the attempt",
        break: ({ checkId, proposal }) => newCheck([proposal], checkId),
        reason: /Tej propozycji już nie ma/,
      },
      {
        name: "a correction saved after the confirmation",
        break: ({ checkId, proposal }) => saveProposal(checkId, 1, proposal),
        reason: /Ktoś zmienił tę propozycję/,
      },
      {
        name: "Allegro does not know any offer of the new model",
        break: () => {
          forget(...norvik.parts[0].offerIds);
          fake.bundles.fault = () => refuse(400);
        },
        reason: /Allegro nie zna ofert „Norvik 415 czarny 41”/,
      },
      {
        name: "Allegro does not know one chosen offer",
        break: () => forget(slippers[1]),
        reason: /Allegro nie zna oferty „Domisia 340 czarny 42”/,
      },
      {
        name: "Allegro refuses to read the bundles",
        break: () => {
          fake.bundles.fault = () => refuse(400);
        },
        reason: /Allegro odmówiło odczytu/,
      },
      {
        name: "another check between the reads and the delete",
        break: ({ checkId, proposal }) => {
          let replaced = false;
          fake.bundles.fault = async () => {
            if (replaced) return undefined;
            replaced = true;
            await newCheck([proposal], checkId);
            return undefined;
          };
        },
        reason: /Tej propozycji już nie ma/,
      },
    ];

    for (const { name, change, before, break: spoil, reason } of cases) {
      await flushRedis();
      fake.reset();
      seedOffers();
      before?.();
      const { proposal, bundle } = withAutomatic(change?.(norvik) ?? norvik);
      const checkId = await newCheck([proposal]);
      const id = await start(checkId, proposal);
      await spoil?.({ proposal, bundle, checkId });
      const count = fake.bundles.all.size;

      const item = await deliver(id, proposal);
      expect(item, name).toMatchObject({
        state: "data_error",
        fix: { key: norvik.key, href: proposalHref(norvik.key) },
      });
      expect(item.reason, name).toMatch(reason);
      // With `deleted` saved, an earlier attempt did change something.
      if (!/deleted/.test(name))
        expect(item.reason?.endsWith(NOTHING), name).toBe(true);
      expect(sent("DELETE"), name).toEqual([]);
      expect(sent("POST"), name).toEqual([]);
      expect(fake.bundles.all.size, name).toBe(count);
    }
  }, 60_000);

  it("repeats when Allegro gives only some of the offers, and waits while a deleted bundle is still shown", async () => {
    seedOffers();
    const { proposal, bundle } = withAutomatic(norvik);
    const checkId = await newCheck([proposal, domisia]);
    const id = await start(checkId, proposal, domisia);
    forget(domisia.parts[0].offerIds[0]);
    fake.promotions.offersTotalExtra = 1;
    expect((await deliver(id, domisia)).state).toBe("retrying");
    expect(sent("GET")).toEqual([]);
    fake.promotions.offersTotalExtra = 0;

    // Another part or model deleted it a moment ago.
    await markAutomaticBundleDeleted(checkId, proposal.key, bundle.id);
    setTimeout(() => {
      fake.bundles.all.delete(bundle.id);
      fake.bundles.displayed.clear();
    }, 1_500);
    expect((await deliver(id, proposal)).state).toBe("succeeded");
    expect(sent("DELETE")).toEqual([]);
  });

  it("creates nothing when Allegro refuses the delete, and repeats only what is not a refusal of the data", async () => {
    const cases = [
      {
        fault: refuse(422, "No way"),
        state: "data_error",
        reason: /^Allegro odmówiło usunięcia.*No way/,
      },
      {
        fault: refuse(403, "No way"),
        state: "retrying",
        reason: /^Allegro odmówiło usunięcia.*No way/,
      },
      { fault: refuse(401), state: "retrying", reason: /logowanie/ },
      { fault: refuse(429), state: "retrying", reason: /liczbę zapytań/ },
    ];
    for (const { fault, state, reason } of cases) {
      await flushRedis();
      fake.reset();
      invalidateAllegroTokenCacheInternal();
      seedOffers();
      const { proposal, bundle } = withAutomatic(norvik);
      const id = await start(await newCheck([proposal]), proposal);
      fake.bundles.fault = breakRequests([["DELETE", fault]]);
      const item = await deliver(id, proposal);
      expect(item.state, String(reason)).toBe(state);
      expect(item.reason).toMatch(reason);
      expect(item.reason?.endsWith(NOTHING)).toBe(true);
      expect(sent("POST")).toEqual([]);
      expect([...fake.bundles.all.keys()]).toEqual([bundle.id]);
    }
  });
});

it("replaces the confirmed automatic bundle, waits until Allegro frees the offers and leaves out sold out sizes", async () => {
  seedOffers();
  const { proposal, bundle } = withAutomatic(norvik);
  const [newModel, boots, ...rest] = contentOf(norvik);
  // Ours from before, not displayed because the automatic one is older, and an automatic one of another model.
  const old = addBundle(fake.bundles, "USER", [newModel, boots]);
  const other = addBundle(fake.bundles, "ALLEGRO", [boots, accessory()]);
  sellOut(newModel[1], boots[2]);
  const checkId = await newCheck([proposal]);
  const id = await start(checkId, proposal);
  // Longer than one pause, so several tries are refused.
  fake.bundles.releaseMs = 1500;
  // Allegro does not show it at once in one size: saving it again helps.
  fake.bundles.hiddenOnce.add(newModel[0]);

  // The message comes twice at once: Allegro would create two bundles (rule 5), only the lock of F9 prevents it.
  await Promise.all([deliver(id, proposal), deliver(id, proposal)]);
  const [item] = await readItems(id);
  expect(item).toMatchObject({
    state: "succeeded",
    result: {
      text: "Zestaw utworzony",
      href: `${fake.url}/oferta/${newModel[0]}`,
    },
  });

  expect(sent("DELETE").map(({ url }) => url)).toEqual([
    `/sale/flexible-bundles/${bundle.id}`,
  ]);
  expect(sent("POST").length).toBeGreaterThan(1);
  const changes = fake.requests.filter(({ method }) => method !== "GET");
  expect(changes[0].method).toBe("DELETE");
  expect(fake.bundles.all.has(old.id) && fake.bundles.all.has(other.id)).toBe(
    true,
  );
  const [, created, ...more] = ours();
  expect(more).toEqual([]);
  expect(idsOf(created)).toEqual([
    newModel.filter((_, index) => index !== 1),
    boots.filter((_, index) => index !== 2),
    ...rest,
  ]);
  expect(created.discount).toBeNull();
  expect(created.slots.map((slot) => slot.entryPoint)).toEqual([
    true,
    ...norvik.slots.map(() => false),
  ]);
  expect(sent("PUT").map(({ url }) => url)).toEqual([
    `/sale/flexible-bundles/${created.id}`,
  ]);
  for (const offerId of idsOf(created)[0])
    expect(fake.bundles.displayed.get(offerId)).toBe(created.id);
  expect(await stored(norvik)).toMatchObject({
    parts: [{ published: true, sentOfferIds: idsOf(created)[0] }],
    automaticBundles: [{ deleted: true }],
  });
}, 30_000);

it("publishes both parts of a split model that share one automatic bundle, at once and one after another", async () => {
  for (const parallel of [true, false]) {
    await flushRedis();
    fake.reset();
    seedOffers();
    const { proposal, bundle } = withAutomatic(pikolo);
    const id = await start(await newCheck([proposal]), proposal);
    // The answer of the list is the same for both, before any of them deletes the bundle.
    const items = parallel
      ? await Promise.all([1, 2].map((part) => deliver(id, proposal, part)))
      : [await deliver(id, proposal, 1), await deliver(id, proposal, 2)];

    expect(items.map(({ state }) => state)).toEqual(["succeeded", "succeeded"]);
    expect(fake.bundles.all.has(bundle.id)).toBe(false);
    const created = ours().map(idsOf);
    expect(created).toHaveLength(2);
    expect(created).toEqual(
      expect.arrayContaining([contentOf(pikolo, 0), contentOf(pikolo, 1)]),
    );
    for (const itsBundle of ours())
      for (const offerId of idsOf(itsBundle)[0])
        expect(fake.bundles.displayed.get(offerId)).toBe(itsBundle.id);
  }

  // The first part has its bundle, so the second must not say that the model has none.
  await flushRedis();
  fake.reset();
  seedOffers();
  const { proposal } = withAutomatic(pikolo);
  const id = await start(await newCheck([proposal]), proposal);
  await deliver(id, proposal, 1);
  sellOut(...pikolo.slots[0].offerIds);
  const second = await deliver(id, proposal, 2);
  expect(second.state).toBe("data_error");
  expect(second.reason).toMatch(
    /jest już usunięty, więc te oferty nie mają teraz żadnego zestawu\.$/,
  );
}, 60_000);

describe("after the automatic bundle is deleted", () => {
  it("says in every reason that the model has no bundle, also in the next attempt and after the last one", async () => {
    seedOffers();
    const [, boots] = contentOf(norvik);
    const deleted = async () => {
      // Or the token of Allegro expires after many attempts.
      clockOffset = 0;
      await flushRedis();
      fake.reset();
      seedOffers();
      const { proposal } = withAutomatic(norvik);
      return {
        proposal,
        id: await start(await newCheck([proposal]), proposal),
      };
    };

    // An offer ends in the meantime. Allegro says "try again" and does not say which one.
    let { proposal, id } = await deleted();
    fake.bundles.fault = ({ method }) => {
      if (method === "DELETE") end(boots[0]);
      return undefined;
    };
    let item = await deliver(id, proposal);
    expect(item).toMatchObject({
      state: "data_error",
      reason: `Oferta „Norvik 812 czarny 41” zakończyła się w trakcie publikacji. ${NONE_LEFT}`,
    });
    // "Ponów" without a correction finds another reason before any change, and the bundle is still gone.
    fake.bundles.fault = () => undefined;
    sellOut(...boots);
    await retryItems(anna, { actionId: id, keys: [item.key] });
    item = await deliver(id, proposal);
    expect(item.reason).toBe(
      `Cała kategoria „Trzewiki” jest wyprzedana. ${NONE_LEFT}`,
    );

    // A long message of Allegro does not push the last sentence out.
    ({ proposal, id } = await deleted());
    fake.bundles.fault = breakRequests([
      ["POST", refuse(422, "Bardzo długi powód. ".repeat(40))],
    ]);
    item = await deliver(id, proposal);
    expect(item.state).toBe("data_error");
    expect(item.reason?.length).toBeLessThanOrEqual(300);
    expect(item.reason?.endsWith(NONE_LEFT)).toBe(true);

    // Three attempts without an answer, then also without a single read in the last one.
    for (const readable of [true, false]) {
      ({ proposal, id } = await deleted());
      let down = false;
      fake.bundles.fault = ({ method }) =>
        method === "POST" || down ? refuse(503) : undefined;
      for (let attempt = 1; attempt <= 3; attempt++) {
        down = attempt === 3 && !readable;
        item = await deliver(id, proposal);
        expect(item.state).toBe(attempt < 3 ? "retrying" : "transient_error");
        moveClock(6 * MINUTE);
      }
      expect(item.reason).toBe(
        // The last request may still create it, so also a read that does not show it proves nothing.
        `Allegro nie odpowiada. ${MAYBE_NONE_LEFT}`,
      );
      expect(sent("DELETE")).toHaveLength(1);
    }

    // The last DELETE without an answer: a read can confirm it, but not that nothing will happen.
    for (const carriedOut of [true, false]) {
      ({ proposal, id } = await deleted());
      const lost: BundleFault = { carriedOut: false, reply: "lost" };
      fake.bundles.fault = breakRequests([
        ["DELETE", lost],
        ["DELETE", lost],
        ["DELETE", { ...lost, carriedOut }],
      ]);
      for (let attempt = 1; attempt <= 3; attempt++) {
        item = await deliver(id, proposal);
        moveClock(6 * MINUTE);
      }
      expect(item.state).toBe("transient_error");
      expect(item.reason).toBe(
        `Allegro nie odpowiada. ${carriedOut ? NONE_LEFT : MAYBE_DELETED}`,
      );
      expect(sent("POST")).toEqual([]);
    }

    // Deleted only in the last attempt, then the proposal expires and Allegro cannot be read.
    ({ proposal, id } = await deleted());
    fake.bundles.fault = breakRequests([
      ["DELETE", refuse(503)],
      ["DELETE", refuse(503)],
    ]);
    let down = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (attempt === 3)
        fake.bundles.fault = async ({ method }) => {
          if (method === "POST") {
            down = true;
            await testRedis().del("bundles:check", "bundles:proposals");
          }
          return down ? refuse(503) : undefined;
        };
      item = await deliver(id, proposal);
      moveClock(6 * MINUTE);
    }
    expect(item).toMatchObject({
      state: "transient_error",
      reason: `Allegro nie odpowiada. ${MAYBE_NONE_LEFT}`,
    });

    // Only one of two was deleted: the model still has the other.
    await flushRedis();
    fake.reset();
    seedOffers();
    const [first, ...others] = norvik.parts[0].offerIds;
    const one = withAutomatic(norvik, [first]);
    const two = withAutomatic(one.proposal, others);
    id = await start(await newCheck([two.proposal]), two.proposal);
    let deletes = 0;
    fake.bundles.fault = ({ method }) =>
      method === "DELETE" && ++deletes === 2 ? refuse(422) : undefined;
    item = await deliver(id, two.proposal);
    expect(item.reason).toMatch(
      /^Allegro odmówiło usunięcia.*Część automatycznych zestawów Allegro jest już usunięta\.$/,
    );
    expect(sent("POST")).toEqual([]);
  }, 60_000);

  it("gives up after 30 seconds: without a bundle it repeats, with a hidden size it warns and the button helps", async () => {
    seedOffers();
    const { proposal } = withAutomatic(norvik);
    fake.bundles.releaseMs = Number.POSITIVE_INFINITY;
    const id = await start(
      await newCheck([proposal, domisia]),
      proposal,
      domisia,
    );
    // A bundle appears in one size between the checks and the request.
    const [offers, slot] = contentOf(domisia);
    const hidden = offers[2];
    let rival: FakeBundle | undefined;
    fake.bundles.fault = ({ method, entryOfferIds }) => {
      if (method === "POST" && entryOfferIds.includes(hidden) && !rival)
        rival = addBundle(fake.bundles, "ALLEGRO", [[hidden], slot]);
      return undefined;
    };
    const [taken, partly] = await Promise.all([
      deliver(id, proposal),
      deliver(id, domisia),
    ]);

    expect(taken).toMatchObject({
      state: "retrying",
      reason: `Allegro nadal zgłasza, że w tych ofertach wyświetla się inny zestaw. ${NONE_LEFT}`,
    });
    expect(partly).toMatchObject({
      state: "warning",
      warning: {
        text: "Zestaw powstał, ale nie wyświetla się w rozmiarze 38.",
        buttonLabel: "Wyświetl we wszystkich",
      },
    });
    const [created] = ours();
    expect(fake.bundles.all.has(rival?.id ?? "")).toBe(true);

    fake.bundles.displayed.delete(hidden);
    await resolveWarning(anna, { actionId: id, key: partly.key });
    expect(fake.bundles.displayed.get(hidden)).toBe(created.id);
    expect(ours()).toHaveLength(1);
  }, 90_000);
});

describe("when the outcome of a request is unknown", () => {
  it("never creates a second bundle and recognises the first one by the offers it sent", async () => {
    const [newModel] = contentOf(norvik);
    const cases: {
      name: string;
      faults: [BundleRequest["method"], BundleFault][];
      states: ActionItem["state"][];
      posts: number;
    }[] = [
      {
        name: "created, the answer is lost",
        faults: [["POST", LOST_AFTER]],
        states: ["retrying", "succeeded"],
        posts: 1,
      },
      {
        name: "created in the last attempt, the answer is lost",
        faults: [
          ["POST", refuse(503)],
          ["POST", refuse(503)],
          ["POST", LOST_AFTER],
        ],
        states: ["retrying", "retrying", "succeeded"],
        posts: 3,
      },
      {
        name: "deleted, the answer is lost",
        faults: [["DELETE", LOST_AFTER]],
        states: ["retrying", "succeeded"],
        posts: 1,
      },
    ];
    for (const { name, faults, states, posts } of cases) {
      await flushRedis();
      fake.reset();
      seedOffers();
      const { proposal } = withAutomatic(norvik);
      const id = await start(await newCheck([proposal]), proposal);
      // Left out now, back before the next attempt: the bundle is compared with what was sent.
      sellOut(newModel[0]);
      fake.bundles.releaseMs = 0;
      fake.bundles.fault = breakRequests(faults);
      for (const state of states) {
        expect((await deliver(id, proposal)).state, name).toBe(state);
        if (posts === 1 && faults[0][0] === "POST") {
          offer(newModel[0]).stock = { available: 2 };
          // The clock of Allegro is 4 minutes behind ours.
          ours()[0].createdAt = new Date(
            Date.parse((await readBundles())?.check.finishedAt ?? "") -
              4 * MINUTE,
          ).toISOString();
        }
        moveClock(6 * MINUTE);
      }
      expect(ours(), name).toHaveLength(1);
      expect(idsOf(ours()[0])[0], name).toEqual(newModel.slice(1));
      expect(sent("POST"), name).toHaveLength(posts);
      expect(sent("DELETE"), name).toHaveLength(1);
      expect((await stored(norvik))?.parts[0].published, name).toBe(true);
    }
  }, 60_000);

  it("says that the bundle is without a correction saved after it was sent", async () => {
    seedOffers();
    const checkId = await newCheck([domisia]);
    const id = await start(checkId, domisia);
    fake.bundles.fault = breakRequests([["POST", LOST_AFTER]]);
    await deliver(id, domisia);
    const corrected = { ...domisia, slots: domisia.slots.slice(1) };
    await saveProposal(checkId, 1, corrected);
    expect(await deliver(id, domisia)).toMatchObject({ state: "retrying" });
    moveClock(MINUTE);
    expect(await deliver(id, domisia)).toMatchObject({
      state: "succeeded",
      result: { text: "Zestaw utworzony w wersji sprzed ostatniej poprawki" },
    });
    expect(ours().map(idsOf)).toEqual([contentOf(domisia)]);
  });

  it("stops at the abort or at its own limit, and sends no other change", async () => {
    const cases = [
      { method: "DELETE", from: withAutomatic, minutes: 5, abort: true },
      { method: "POST", from: withAutomatic, minutes: 5, abort: true },
      // Its own limit, 100 s before the end of the claim, passes in a moment.
      { method: "POST", from: null, minutes: 102 / 60, abort: false },
    ] as const;
    for (const { method, from, minutes, abort } of cases) {
      await flushRedis();
      fake.reset();
      seedOffers();
      const proposal = from ? from(norvik).proposal : domisia;
      const checkId = await newCheck([proposal]);
      const [item] = await readItems(await start(checkId, proposal));
      let wake = () => {};
      const asleep = new Promise<void>((resolve) => {
        wake = resolve;
      });
      fake.bundles.releaseMs = 0;
      fake.bundles.fault = breakRequests([
        [method, { carriedOut: true, reply: "lost", after: asleep }],
      ]);
      const controller = new AbortController();
      const context = {
        actionId: "action",
        author: { id: "anna", name: "Anna" },
        settings: {
          checkId,
          versions: { [proposal.key]: 1 },
          withAutomatic: [proposal.key],
        },
        signal: controller.signal,
        attempt: 1,
      };
      const ended = publishOperation
        .perform({ ...item, deadline: Date.now() + minutes * MINUTE }, context)
        .then(
          () => "done",
          () => "stopped",
        );
      await vi.waitFor(() => expect(sent(method).length).toBe(1), 5_000);
      if (abort) controller.abort();
      const late = new Promise((resolve) =>
        setTimeout(() => resolve("still waits"), 4_000),
      );
      expect(await Promise.race([ended, late]), method).toBe("stopped");
      const changes = () =>
        fake.requests.filter((request) => request.method !== "GET").length;
      const before = changes();
      wake();
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      expect(changes(), method).toBe(before);
    }

    // Too little time to create the new bundle: the old one stays.
    await flushRedis();
    fake.reset();
    seedOffers();
    const { proposal, bundle } = withAutomatic(norvik);
    const checkId = await newCheck([proposal]);
    const [item] = await readItems(await start(checkId, proposal));
    await expect(
      publishOperation.perform(
        { ...item, deadline: Date.now() + 170_000 },
        {
          actionId: "action",
          author: { id: "anna", name: "Anna" },
          settings: {
            checkId,
            versions: { [proposal.key]: 1 },
            withAutomatic: [proposal.key],
          },
          signal: new AbortController().signal,
          attempt: 1,
        },
      ),
    ).rejects.toThrow(`Allegro odpowiadało zbyt wolno. ${NOTHING}`);
    expect(fake.bundles.all.has(bundle.id)).toBe(true);
  }, 60_000);

  it("goes on after a worker that stopped right after the delete", async () => {
    seedOffers();
    const { proposal, bundle } = withAutomatic(norvik);
    const id = await start(await newCheck([proposal]), proposal);
    let wake = () => {};
    const asleep = new Promise<void>((resolve) => {
      wake = resolve;
    });
    fake.bundles.fault = breakRequests([
      ["DELETE", { ...LOST_AFTER, after: asleep }],
    ]);
    const first = deliver(id, proposal);
    await vi.waitFor(() => expect(fake.bundles.all.has(bundle.id)).toBe(false));

    moveClock(6 * MINUTE);
    expect((await deliver(id, proposal)).state).toBe("succeeded");
    wake();
    expect((await first).state).toBe("succeeded");
    expect(ours().map(idsOf)).toEqual([contentOf(norvik)]);
    expect((await stored(norvik))?.automaticBundles[0].deleted).toBe(true);
  }, 30_000);
});

it("publishes the corrected proposal with „Ponów”, refuses it after a new check and never takes an old bundle for its own", async () => {
  seedOffers();
  const { proposal } = withAutomatic(norvik);
  // Ours with the same offers from before the check, not displayed.
  const old = addBundle(fake.bundles, "USER", [
    contentOf(norvik)[0],
    contentOf(norvik)[1],
  ]);
  old.createdAt = new Date(Date.now() - 24 * 60 * MINUTE).toISOString();
  const checkId = await newCheck([proposal, domisia]);
  const id = await start(checkId, proposal, domisia);
  // The offers to send are saved, then nothing changes.
  fake.bundles.fault = breakRequests([["DELETE", refuse(422)]]);
  const refused = await deliver(id, proposal);
  expect(refused.state).toBe("data_error");
  const [slot] = domisia.slots;
  sellOut(...slot.offerIds);
  const other = await deliver(id, domisia);
  expect(other.state).toBe("data_error");

  const corrected = { ...proposal, slots: proposal.slots.slice(1) };
  expect(await saveProposal(checkId, 1, corrected)).toMatchObject({
    status: "saved",
  });
  await retryItems(anna, { actionId: id, keys: [refused.key] });
  expect((await deliver(id, proposal)).state).toBe("succeeded");
  expect(ours().map(idsOf)).toEqual([idsOf(old), contentOf(corrected)]);
  expect(sent("PUT")).toEqual([]);

  await newCheck([domisia], checkId);
  offer(slot.offerIds[0]).stock = { available: 1 };
  const posts = sent("POST").length;
  await retryItems(anna, { actionId: id, keys: [other.key] });
  const stale = await deliver(id, domisia);
  expect(stale.state).toBe("data_error");
  expect(stale.reason).toMatch(
    /^Tej propozycji już nie ma.* W tej próbie niczego nie zmieniliśmy\.$/,
  );
  // With an automatic bundle an earlier attempt could have deleted it, and nobody remembers it any more.
  await expect(
    publishOperation.perform(refused, {
      actionId: id,
      author: { id: "anna", name: "Anna" },
      settings: {
        checkId,
        versions: { [proposal.key]: 1 },
        withAutomatic: [proposal.key],
      },
      signal: new AbortController().signal,
      attempt: 2,
    }),
  ).rejects.toThrow(
    /^Tej propozycji już nie ma.* Wcześniejsza próba mogła usunąć automatyczny zestaw Allegro, więc model może nie mieć teraz żadnego zestawu\.$/,
  );
  expect(sent("POST")).toHaveLength(posts);
}, 30_000);

it("starts one item for every part that is not published, only for the proposals the person saw", async () => {
  const few = named("Pikolo Set");
  const checkId = await newCheck([pikolo, few, norvik]);
  const input = (item: Proposal, version = item.version) => ({
    id: randomUUID(),
    checkId,
    proposals: [{ key: item.key, version }],
  });
  const refusals = [
    { input: input(norvik, 2), message: /Ktoś zmienił tę propozycję/ },
    { input: input(few), message: /Za mało kategorii.*2 z 3/ },
    { input: input(domisia), message: /już nie ma/ },
    {
      input: { ...input(norvik), checkId: randomUUID() },
      message: /już nie ma/,
    },
  ];
  for (const refusal of refusals)
    await expect(startPublish(anna, refusal.input)).rejects.toThrow(
      refusal.message,
    );

  const click = input(pikolo);
  const [action, again] = await Promise.all([
    startPublish(anna, click),
    startPublish(anna, click),
  ]);
  expect(again.id).toBe(action.id);
  expect(action).toMatchObject({ title: "Publikacja zestawów", total: 2 });
  expect(await readItems(action.id)).toMatchObject([
    { name: "Pikolo 77, zestaw 1 z 2", description: "Śniegowce dziecięce" },
    { name: "Pikolo 77, zestaw 2 z 2", href: proposalHref(pikolo.key) },
  ]);

  await startBackgroundAction(anna, checkOperation, {
    id: randomUUID(),
    title: "check",
    items: [{ key: "check", name: "check" }],
    settings: { season: "zima", previousCheckId: checkId },
  });
  await expect(startPublish(anna, input(norvik))).rejects.toThrow(
    /Trwa przygotowywanie/,
  );
});
