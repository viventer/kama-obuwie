import { beforeEach, describe, expect, it } from "vitest";
import {
  approveImport,
  deleteImport,
  saveImport,
} from "@/modules/drafts/server/imports";
import {
  draftOf,
  drafts,
  readImport,
  readPhotos,
} from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { panelUser } from "../../drivers/ai";
import {
  basisOf,
  cardOf,
  hasFile,
  savedImport,
  savedPhoto,
} from "../../drivers/drafts";
import { isolateTests } from "../../support/intTests";

isolateTests();

let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

const allDrafts = async () => (await drafts().get()).docs.map(draftOf);

describe("approving an import", () => {
  it("makes a new draft of a card without brand and code, and two cards with the same colors make two drafts", async () => {
    await savedImport("import-a", [
      cardOf("a", ["czarny"]),
      cardOf("b", ["czarny"]),
    ]);
    const { draftIds } = await approveImport(anna, {
      importId: "import-a",
      cardIds: ["a", "b"],
      ...basisOf(),
    });
    expect(draftIds).toHaveLength(2);
    expect(await allDrafts()).toMatchObject([
      { brand: "", manufacturerCode: "", modelKey: "" },
      { brand: "", manufacturerCode: "", modelKey: "" },
    ]);
  });

  it("passes the brand and the code of a card from an old import to its draft, without the text of the old switch", async () => {
    await savedImport("import-a", [
      cardOf("a", ["czarny"], { brand: " Torven ", manufacturerCode: "TR 90" }),
      cardOf("b", ["biały"], { brand: "Bez marki", manufacturerCode: "77" }),
    ]);
    await approveImport(anna, {
      importId: "import-a",
      cardIds: ["a", "b"],
      ...basisOf(),
    });
    const byCode = (await allDrafts()).sort((a, b) =>
      a.manufacturerCode.localeCompare(b.manufacturerCode),
    );
    expect(byCode).toMatchObject([
      { brand: "", manufacturerCode: "77", modelKey: "|77" },
      { brand: "Torven", manufacturerCode: "TR 90", modelKey: "torven|tr90" },
    ]);
  });

  it("gives the same answer when the first one got lost, also when the import is gone", async () => {
    await savedImport("import-a", [
      cardOf("a", ["czarny"]),
      cardOf("b", ["biały"]),
    ]);
    // Removed from its group, so it is in no draft.
    await savedPhoto("removed", { importId: "import-a" });

    const first = { importId: "import-a", cardIds: ["a"], ...basisOf(1) };
    const partial = await approveImport(anna, first);
    expect(partial.import).toMatchObject({ revision: 2, cards: [{ id: "b" }] });
    expect(await approveImport(anna, first)).toEqual(partial);
    expect(await hasFile("removed")).toBe(true);

    const last = { importId: "import-a", cardIds: ["b"], ...basisOf(2) };
    const whole = await approveImport(anna, last);
    expect(whole.import).toBeNull();
    expect(await approveImport(anna, last)).toEqual(whole);

    expect((await allDrafts()).map(({ id }) => id).sort()).toEqual(
      [...partial.draftIds, ...whole.draftIds].sort(),
    );
    const photos = await readPhotos(["a-czarny-1", "b-bialy-2", "removed"]);
    expect([...photos.values()].map(({ draftId }) => draftId)).toEqual([
      partial.draftIds[0],
      whole.draftIds[0],
    ]);
    expect(await hasFile("a-czarny-1")).toBe(true);
    expect(await hasFile("removed")).toBe(false);
  });
});

describe("a saved import", () => {
  it("refuses an old window, another person and photos that are not its own", async () => {
    const card = cardOf("a", ["czarny"]);
    await savedImport("import-a", [card]);
    await savedPhoto("foreign", { importId: "import-b" });
    await savedPhoto("approved", { importId: "import-a", draftId: "draft-1" });
    const withPhotos = (photoIds: string[]) => ({
      importId: "import-a",
      cards: [{ ...card, groups: [{ ...card.groups[0], photoIds }] }],
    });

    for (const ids of [["foreign"], ["approved"], ["a-czarny-1", "a-czarny-1"]])
      await expect(
        saveImport(anna, { ...withPhotos(ids), ...basisOf() }),
      ).rejects.toMatchObject({ code: "INVALID" });
    const input = { ...withPhotos(["a-czarny-1"]), ...basisOf() };
    expect(await saveImport(anna, input)).toEqual({ revision: 2 });
    expect(await saveImport(anna, input)).toEqual({ revision: 2 });
    await expect(
      saveImport(anna, { ...withPhotos([]), ...basisOf(1) }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      saveImport(kasia, { ...withPhotos([]), ...basisOf(2) }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await readImport("import-a"))?.cards).toEqual(input.cards);
  });

  it("is deleted with its photos, but not with the ones of approved models", async () => {
    await savedImport("import-a", [cardOf("a", ["czarny"])]);
    await savedPhoto("approved", { importId: "import-a", draftId: "draft-1" });
    await deleteImport(anna, { importId: "import-a" });
    await deleteImport(anna, { importId: "import-a" });
    expect(await readImport("import-a")).toBeNull();
    expect([...(await readPhotos(["a-czarny-1", "approved"])).keys()]).toEqual([
      "approved",
    ]);
    expect([await hasFile("a-czarny-1"), await hasFile("approved")]).toEqual([
      false,
      true,
    ]);
  });
});
