import { randomUUID } from "node:crypto";
import { beforeEach, expect, it } from "vitest";
import { bundlesViews } from "@/modules/bundles/fixtures";
import {
  markAutomaticBundleDeleted,
  readBundles,
  replaceBundles,
  savePartProgress,
  saveProposal,
} from "@/modules/bundles/server/store";
import { flushRedis, testRedis } from "../../support/redis";

const { check, proposals, candidates } = bundlesViews.ready;
if (!check) throw new Error("The fixture has no check");
const summary = check;
// The one with two parts.
const split = proposals.find(({ parts }) => parts.length === 2) ?? proposals[0];

beforeEach(flushRedis);

const replace = (id: string, previousCheckId: string | null) =>
  replaceBundles({
    check: { ...summary, id },
    previousCheckId,
    proposals,
    candidates,
  });

/** Saves the proposals of a new check and returns its id. */
async function newCheck(previousCheckId: string | null = null) {
  const id = randomUUID();
  expect(await replace(id, previousCheckId)).toBe(true);
  return id;
}

const stored = async (key: string) =>
  (await readBundles())?.proposals.get(key) ?? null;

it("saves a changed proposal only over the version and the check the person saw", async () => {
  const oldCheck = await newCheck();
  const checkId = await newCheck(oldCheck);
  // An empty list must come back as a list.
  const changed = { ...split, slots: [] };

  expect(await saveProposal(oldCheck, 1, changed)).toEqual({ status: "stale" });
  expect(await saveProposal(checkId, 2, changed)).toEqual({
    status: "conflict",
  });
  expect(await stored(split.key)).toEqual(split);

  // Two people save over the same version at the same moment: one of them has to look again.
  const results = await Promise.all([
    saveProposal(checkId, 1, changed),
    saveProposal(checkId, 1, { ...split, slots: split.slots.slice(1) }),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([
    "conflict",
    "saved",
  ]);
  const winner = results[0].status === "saved" ? [] : split.slots.slice(1);
  expect(await stored(split.key)).toEqual({
    ...split,
    slots: winner,
    version: 2,
    edited: true,
  });
});

it("keeps what was published when the proposal is changed and drops it with the next check", async () => {
  const checkId = await newCheck();
  const [first, second] = split.parts;
  const sent = first.offerIds.slice(1);

  await Promise.all([
    savePartProgress(
      checkId,
      { key: split.key, number: 1 },
      { sentOfferIds: sent, sentVersion: 1, published: true },
    ),
    savePartProgress(
      checkId,
      { key: split.key, number: 2 },
      { sentOfferIds: second.offerIds, sentVersion: 1, published: false },
    ),
    // A person read the proposal before the parts were sent.
    saveProposal(checkId, 1, { ...split, slots: split.slots.slice(1) }),
  ]);
  expect(await stored(split.key)).toMatchObject({
    version: 2,
    parts: [
      { number: 1, sentOfferIds: sent, published: true },
      { number: 2, sentOfferIds: second.offerIds, published: false },
    ],
  });

  await newCheck(checkId);
  expect(await stored(split.key)).toEqual(split);
  expect(
    await savePartProgress(
      checkId,
      { key: split.key, number: 1 },
      { sentOfferIds: sent, sentVersion: 1, published: true },
    ),
  ).toBe(false);
  expect(await stored(split.key)).toEqual(split);

  for (const key of ["check", "proposals", "candidates"])
    expect(await testRedis().ttl(`bundles:${key}`), key).toBeGreaterThan(
      86_000,
    );
});

it("does not let a repeated old check replace a newer one", async () => {
  const first = await newCheck();
  const second = await newCheck(first);

  // Started when `first` was on the page, and when there was none.
  expect(await replace(randomUUID(), first)).toBe(false);
  expect(await replace(randomUUID(), null)).toBe(false);
  expect((await readBundles())?.check.id).toBe(second);
  // The same check again, after an attempt without an answer.
  expect(await replace(second, first)).toBe(true);
});

it("remembers a deleted automatic bundle in every proposal that has it, until the next check", async () => {
  const [first, other] = proposals;
  const [bundle] = first.automaticBundles;
  const id = randomUUID();
  await replaceBundles({
    check: { ...summary, id },
    previousCheckId: null,
    proposals: [first, { ...other, automaticBundles: [bundle] }],
    candidates,
  });
  const deleted = async (key: string) =>
    (await stored(key))?.automaticBundles.map((item) => item.deleted);

  expect(await markAutomaticBundleDeleted(id, first.key, bundle.id)).toBe(true);
  expect(await deleted(first.key)).toEqual([true]);
  expect(await deleted(other.key)).toEqual([true]);

  await newCheck(id);
  expect(await deleted(first.key)).toEqual([false]);
  expect(await markAutomaticBundleDeleted(id, first.key, bundle.id)).toBe(
    false,
  );
});
