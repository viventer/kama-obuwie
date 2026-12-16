import { randomUUID } from "node:crypto";
import { beforeEach, expect, it } from "vitest";
import { bundlesViews } from "@/modules/bundles/fixtures";
import {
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

/** Saves the proposals of a new check and returns its id. */
async function newCheck(): Promise<string> {
  const id = randomUUID();
  await replaceBundles({ check: { ...summary, id }, proposals, candidates });
  return id;
}

const stored = async (key: string) =>
  (await readBundles())?.proposals.get(key) ?? null;

it("saves a changed proposal only over the version and the check the person saw", async () => {
  const oldCheck = await newCheck();
  const checkId = await newCheck();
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
      { sentOfferIds: sent, published: true },
    ),
    savePartProgress(
      checkId,
      { key: split.key, number: 2 },
      { sentOfferIds: second.offerIds, published: false },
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

  await newCheck();
  expect(await stored(split.key)).toEqual(split);
  expect(
    await savePartProgress(
      checkId,
      { key: split.key, number: 1 },
      { sentOfferIds: sent, published: true },
    ),
  ).toBe(false);
  expect(await stored(split.key)).toEqual(split);

  for (const key of ["check", "proposals", "candidates"])
    expect(await testRedis().ttl(`bundles:${key}`), key).toBeGreaterThan(
      86_000,
    );
});
