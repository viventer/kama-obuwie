import { beforeEach, describe, expect, it } from "vitest";
import { cardFixtures, importFixtures } from "@/modules/drafts/fixtures";
import {
  PhotoImportSchema,
  type ProductDraft,
  ProductDraftSchema,
} from "@/modules/drafts/schemas";
import {
  lockDraft,
  readLocks,
  requireLock,
  unlockDraft,
} from "@/modules/drafts/server/lock";
import {
  drafts,
  newPhotoDocument,
  photoImports,
  readDraft,
  readImport,
  toDocument,
} from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { panelUser } from "../../drivers/ai";
import { isolateTests } from "../../support/intTests";
import { testRedis } from "../../support/redis";

isolateTests();

describe("documents", () => {
  it("come back from Firestore as they were saved, with sizes like 36-37 and 40.5 as keys", async () => {
    const all = new Map<string, ProductDraft>(
      cardFixtures.map(({ screen, state, data }, index) => [
        `${index} ${screen} ${state}`,
        data.draft,
      ]),
    );
    expect([...all.values()].some(({ basics }) => "40.5" in basics.stock)).toBe(
      true,
    );

    for (const [name, draft] of all) {
      const ref = drafts().doc();
      await ref.set(toDocument(ProductDraftSchema, draft));
      // toEqual ignores the fields that are undefined, which are not saved.
      expect(await readDraft(ref.id), name).toEqual({ ...draft, id: ref.id });
    }
    for (const { state, data } of importFixtures) {
      const ref = photoImports().doc();
      await ref.set(toDocument(PhotoImportSchema, data.import));
      expect(await readImport(ref.id), state).toEqual({
        ...data.import,
        id: ref.id,
      });
      for (const { id: _, thumbUrl, url, ...photo } of data.photos)
        expect(newPhotoDocument(photo)).toEqual(photo);
    }
  });
});

describe("the lock of a draft", () => {
  const id = "draft-1";
  const inWindow = (letter: string) => ({
    id,
    windowId: `${letter.repeat(8)}-0000-4000-8000-000000000000`,
  });
  let anna: Actor;
  let kasia: Actor;
  beforeEach(async () => {
    anna = await panelUser("Anna");
    kasia = await panelUser("Kasia");
  });

  it("belongs to one person until that person leaves", async () => {
    expect(await lockDraft(anna, inWindow("a"))).toEqual({ kind: "own" });
    expect(await lockDraft(kasia, inWindow("b"))).toMatchObject({
      kind: "other",
      person: { name: "Anna" },
    });
    await expect(requireLock(kasia, id)).rejects.toMatchObject({
      code: "CONFLICT",
    });

    await unlockDraft(kasia, inWindow("a"));
    expect(await readLocks(kasia, [id, "free"])).toMatchObject([
      { kind: "other", person: { name: "Anna" } },
      null,
    ]);
    await unlockDraft(anna, inWindow("a"));
    expect(await lockDraft(kasia, inWindow("b"))).toEqual({ kind: "own" });
  });

  it("is released only by the window of that person that used it last", async () => {
    await lockDraft(anna, inWindow("a"));
    await requireLock(anna, id, inWindow("b").windowId);
    // An operation without a window, e.g. an upload.
    await requireLock(anna, id);
    await unlockDraft(anna, inWindow("a"));
    expect(await readLocks(anna, [id])).toEqual([{ kind: "own" }]);
    await unlockDraft(anna, inWindow("b"));
    expect(await readLocks(anna, [id])).toEqual([null]);
  });

  it("taken by an operation without a window is released by any window of that person", async () => {
    await requireLock(anna, id);
    await unlockDraft(kasia, inWindow("a"));
    expect(await readLocks(anna, [id])).toEqual([{ kind: "own" }]);
    await unlockDraft(anna, inWindow("a"));
    expect(await readLocks(anna, [id])).toEqual([null]);
  });

  it("goes to one of two people who open the model at the same moment", async () => {
    const answers = await Promise.all(
      [anna, kasia].map((actor) => lockDraft(actor, { id })),
    );
    expect(answers.map(({ kind }) => kind).sort()).toEqual(["other", "own"]);
  });

  it("ends 10 minutes after the last save, and a save extends it", async () => {
    const ttl = () => testRedis().pttl(`draft-lock:${id}`);
    await lockDraft(anna, { id });
    await testRedis().pexpire(`draft-lock:${id}`, 5_000);
    await requireLock(anna, id);
    expect(await ttl()).toBeGreaterThan(9 * 60_000);
    expect(await ttl()).toBeLessThanOrEqual(10 * 60_000);
  });
});
