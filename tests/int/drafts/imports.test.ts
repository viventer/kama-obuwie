import { beforeEach, describe, expect, it } from "vitest";
import {
  approveImport,
  deleteImport,
  findExistingModels,
  saveImport,
} from "@/modules/drafts/server/imports";
import { lockDraft, unlockDraft } from "@/modules/drafts/server/lock";
import {
  draftOf,
  drafts,
  readDraft,
  readImport,
  readPhotos,
} from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import {
  basisOf,
  cardOf,
  hasFile,
  savedDraft,
  savedImport,
  savedPhoto,
} from "../../drivers/drafts";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { isolateTests } from "../../support/intTests";

isolateTests();

let anna: Actor;
let kasia: Actor;
beforeEach(async () => {
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

const allDrafts = async () => (await drafts().get()).docs.map(draftOf);

const publishedModel = async () => {
  await adminDB
    .collection("offers")
    .doc("offer-1")
    .set(
      buildOffer({
        productId: "product-1",
        initialSellingPrices: { AL1: "159.00", DTC: "149.00", POS: "139.00" },
        sellingPrices: { AL1: "99.00", DTC: "99.00", POS: "99.00" },
      }),
    );
  await adminDB
    .collection("products")
    .doc("product-1")
    .set(
      buildProduct({
        brand: "TORVEN",
        manufacturerCode: "tr 90",
        colorVariants: [{ color: "czarny" }],
        offersIds: { czarny: "offer-1" },
        sizingTableId: "table-1",
        responsibleProducer: { AL1: "Torven sp. z o.o." },
        parameters: { required: { Materiał: "skóra" }, optional: {} },
        description: [
          { elementsTypes: ["text"], elements: [{ content: "<p>Opis</p>" }] },
        ],
      }),
    );
};

describe("approving an import", () => {
  it("makes one draft when two people approve the same model at once, and the other one can then join it", async () => {
    await savedImport("import-a", [cardOf("a", ["czarny"])]);
    await savedImport("import-b", [
      cardOf("b", ["biały"], { brand: "torven", manufacturerCode: "tr 90" }),
    ]);
    const answers = await Promise.allSettled([
      approveImport(anna, {
        importId: "import-a",
        cardIds: ["a"],
        ...basisOf(),
      }),
      approveImport(kasia, {
        importId: "import-b",
        cardIds: ["b"],
        ...basisOf(),
      }),
    ]);
    const refused = answers.filter(({ status }) => status === "rejected");
    expect(refused).toMatchObject([{ reason: { code: "INVALID" } }]);
    const [draft, ...others] = await allDrafts();
    expect(others).toEqual([]);

    // The loser keeps the import and answers the question.
    const [loser, importId, card] =
      answers[0].status === "rejected"
        ? ([anna, "import-a", cardOf("a", ["czarny"])] as const)
        : ([kasia, "import-b", cardOf("b", ["biały"])] as const);
    const { revision } = await saveImport(loser, {
      importId,
      cards: [
        {
          ...card,
          decision: { kind: "join", target: "draft", id: draft.id },
        },
      ],
      ...basisOf(),
    });
    expect(
      await approveImport(loser, {
        importId,
        cardIds: [card.id],
        ...basisOf(revision),
      }),
    ).toEqual({ draftIds: [draft.id], import: null });
    expect(await allDrafts()).toMatchObject([
      { brand: draft.brand, revision: 2, colors: [{}, {}] },
    ]);
  });

  it("gives the same answer when the first one got lost, also when the import is gone", async () => {
    await savedImport("import-a", [
      cardOf("a", ["czarny"]),
      cardOf("b", ["biały"], { manufacturerCode: "TR-91" }),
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

  it("joins a draft: takes back Gotowe for a new color, adds photos to the same one, and its open window is not the author", async () => {
    const before = await savedDraft("draft-1", {
      brand: "Torven",
      manufacturerCode: "TR 90",
      modelKey: "torven|tr90",
      lastSaveId: crypto.randomUUID(),
    });
    const black = before.colors.find(({ color }) => color === "czarny");
    const join = { kind: "join", target: "draft", id: "draft-1" } as const;
    await savedImport("import-a", [
      cardOf("a", ["zielony"], { decision: join }),
      cardOf("b", ["czarny"], { decision: join }),
    ]);
    const input = {
      importId: "import-a",
      cardIds: ["a", "b"],
      ...basisOf(),
    };

    const open = { id: "draft-1", windowId: crypto.randomUUID() };
    await lockDraft(kasia, open);
    // Not CONFLICT: the import itself can still be saved.
    await expect(approveImport(anna, input)).rejects.toMatchObject({
      code: "INVALID",
      message: expect.stringContaining("Kasia"),
    });
    await unlockDraft(kasia, open);
    await approveImport(anna, input);

    const draft = await readDraft("draft-1");
    expect(draft).toMatchObject({
      revision: 2,
      lastSaveId: input.saveId,
      manufacturerCode: "TR 90",
      // The new color has 2 photos, and the description shows the 4th and the 5th.
      doneStages: ["parameters"],
      colorsToCheck: {
        photos: ["a-zielony", black?.id],
        basics: ["a-zielony"],
        titles: ["a-zielony"],
      },
    });
    expect(draft?.colors).toHaveLength(before.colors.length + 1);
    expect(draft?.colors.find(({ id }) => id === black?.id)?.photoIds).toEqual([
      ...(black?.photoIds ?? []),
      "b-czarny-1",
      "b-czarny-2",
    ]);
  });

  it("adds a color to a published model with its data, and refuses a color it already has", async () => {
    await publishedModel();
    const join = { kind: "join", target: "product", id: "product-1" } as const;
    await savedImport("import-a", [
      cardOf("a", ["biały"], { decision: join }),
      cardOf("b", ["czarny"], { decision: { kind: "separate" } }),
      cardOf("c", ["czarny"], { decision: join }),
    ]);
    for (const id of ["b", "c"])
      await expect(
        approveImport(anna, {
          importId: "import-a",
          cardIds: ["a", id],
          ...basisOf(),
        }),
      ).rejects.toMatchObject({
        code: "INVALID",
        message: expect.stringContaining("czarny"),
      });
    expect(await allDrafts()).toEqual([]);

    await approveImport(anna, {
      importId: "import-a",
      cardIds: ["a"],
      ...basisOf(),
    });
    expect(await allDrafts()).toMatchObject([
      {
        addsColorTo: "product-1",
        brand: "TORVEN",
        manufacturerCode: "tr 90",
        colors: [{ color: "biały", title: "" }],
        basics: { sizingTableId: "table-1", stock: {} },
        parameters: { required: { Materiał: "skóra" } },
        responsibleProducer: "Torven sp. z o.o.",
        description: [{ row: { elements: [{ content: "<p>Opis</p>" }] } }],
        offerSettings: {
          prices: { AL1: "159.00", DTC: "149.00", POS: "139.00" },
        },
        doneStages: ["parameters", "description"],
      },
    ]);
  });
});

describe("findExistingModels", () => {
  it("finds the product, the drafts with its new colors and the old product, whatever the spelling", async () => {
    await publishedModel();
    const change = {
      brand: "Torven",
      manufacturerCode: "TR-90",
      modelKey: "torven|tr90",
    };
    await savedDraft("adds", { ...change, addsColorTo: "product-1" });
    await savedDraft("separate", change);
    await savedDraft("waits", { ...change, waitsForDraft: "separate" });
    // Its publication has made the offer, so the product stands for it.
    await savedDraft("published", {
      ...change,
      colors: [{ id: "c", color: "czarny", photoIds: [], title: "" }],
      publication: { productId: "product-1", actionId: "x", offers: {} },
    });
    await savedDraft("other", {});
    await adminDB
      .collection("legacyProducts")
      .doc("legacy-1")
      .set({
        ...{ brand: "torven", manufacturerCode: "TR 90" },
        colorVariantName: "szary",
      });

    const found = await findExistingModels(anna, {
      brand: " torven",
      manufacturerCode: "Tr 90",
    });
    expect(
      Object.fromEntries(
        found.map(({ id, kind, modelId }) => [id, `${kind} ${modelId}`]),
      ),
    ).toEqual({
      "product-1": "product product-1",
      adds: "draft product-1",
      separate: "draft separate",
      waits: "draft separate",
      "legacy-1": "legacy legacy-1",
    });
    expect(found.find(({ id }) => id === "separate")?.imageUrl).toContain(
      "thumb.jpg",
    );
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
