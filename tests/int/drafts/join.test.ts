import { beforeEach, describe, expect, it } from "vitest";
import { findExistingModels, joinModel } from "@/modules/drafts/server/join";
import { lockDraft, unlockDraft } from "@/modules/drafts/server/lock";
import { readDraft, readPhotos } from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import { basisOf, savedDraft, savedPhoto } from "../../drivers/drafts";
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

const torven = {
  brand: "Torven",
  manufacturerCode: "TR-90",
  modelKey: "torven|tr90",
};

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
        purchasePrice: 70,
        suggestedPrice: 189,
        responsibleProducer: { AL1: "Torven sp. z o.o." },
        parameters: { required: { Materiał: "skóra" }, optional: {} },
        description: [
          { elementsTypes: ["text"], elements: [{ content: "<p>Opis</p>" }] },
        ],
      }),
    );
};

const color = (id: string, name: string, photoIds: string[]) => ({
  id,
  color: name,
  photoIds,
  title: `Botki Torven ${name}`,
});

describe("joining a product", () => {
  it("turns the draft into new colors of the product, and refuses a color the product has", async () => {
    await publishedModel();
    await savedDraft("black", {
      ...torven,
      colors: [color("c-black", "czarny", ["black-1"])],
    });
    await expect(
      joinModel(anna, {
        draftId: "black",
        target: { kind: "product", id: "product-1" },
        ...basisOf(),
      }),
    ).rejects.toMatchObject({
      code: "INVALID",
      message: expect.stringContaining("czarny"),
    });

    const before = await savedDraft("draft-1", {
      ...torven,
      separateModelKey: torven.modelKey,
      doneStages: ["photos", "basics"],
      colors: [
        {
          ...color("c-green", "zielony", ["green-1", "green-2"]),
          stock: { "38": 1 },
        },
      ],
    });
    const input = {
      draftId: "draft-1",
      target: { kind: "product", id: "product-1" },
      ...basisOf(),
    } as const;
    expect(await joinModel(anna, input)).toMatchObject({ draftId: "draft-1" });

    const draft = await readDraft("draft-1");
    expect(draft).toMatchObject({
      revision: 2,
      lastSaveId: input.saveId,
      addsColorTo: "product-1",
      brand: "TORVEN",
      manufacturerCode: "tr 90",
      modelKey: torven.modelKey,
      colors: [
        {
          id: "c-green",
          photoIds: ["green-1", "green-2"],
          title: "Botki Torven zielony",
        },
      ],
      basics: {
        purchasePrice: 70,
        suggestedPrice: 189,
        sizingTableId: "table-1",
        stockPerColor: false,
        stock: {},
      },
      parameters: { required: { Materiał: "skóra" } },
      responsibleProducer: "Torven sp. z o.o.",
      description: [{ row: { elements: [{ content: "<p>Opis</p>" }] } }],
      offerSettings: { prices: { AL1: "159.00", DTC: "149.00" } },
      colorsToCheck: {},
    });
    expect(draft?.basics.stock).toEqual({});
    expect(draft?.colors[0].stock).toBeUndefined();
    expect(draft?.separateModelKey).toBeUndefined();
    expect(draft?.descriptionBasis).toBeUndefined();
    expect(before.doneStages).toContain("basics");
    expect(draft?.doneStages).toEqual(
      expect.arrayContaining(["parameters", "description"]),
    );
    expect(draft?.doneStages).not.toContain("basics");

    // The answer got lost.
    expect(await joinModel(anna, input)).toMatchObject({ draftId: "draft-1" });
    expect(await readDraft("draft-1")).toMatchObject({ revision: 2 });
  });
});

describe("joining a draft", () => {
  it("moves the colors and every photo to the target and deletes the draft, also when the answer got lost", async () => {
    await savedDraft("target", {
      ...torven,
      colors: [color("t-black", "czarny", ["t-black-1"])],
    });
    await savedDraft("draft-1", {
      ...torven,
      colors: [
        color("c-green", "zielony", ["green-1", "green-2"]),
        color("c-black", "czarny", ["black-1"]),
      ],
    });
    // Removed from its color, so it is in no color.
    await savedPhoto("removed", { draftId: "draft-1" });
    const input = {
      draftId: "draft-1",
      target: { kind: "draft", id: "target" },
      ...basisOf(),
    } as const;

    const open = { id: "target", windowId: crypto.randomUUID() };
    await lockDraft(kasia, open);
    // Not CONFLICT: the window of draft-1 can still save it.
    await expect(joinModel(anna, input)).rejects.toMatchObject({
      code: "INVALID",
      message: expect.stringContaining("Kasia"),
    });
    await unlockDraft(kasia, open);

    expect(await joinModel(anna, input)).toMatchObject({ draftId: "target" });
    expect(await readDraft("draft-1")).toBeNull();
    const target = await readDraft("target");
    expect(target).toMatchObject({
      revision: 2,
      lastSaveId: input.saveId,
      colors: [
        { id: "t-black", photoIds: ["t-black-1", "black-1"] },
        { id: "c-green", photoIds: ["green-1", "green-2"] },
      ],
      colorsToCheck: {
        photos: ["c-green", "t-black"],
        basics: ["c-green"],
        titles: ["c-green"],
      },
    });
    const photos = await readPhotos([
      "green-1",
      "green-2",
      "black-1",
      "removed",
    ]);
    expect([...photos.values()].map(({ draftId }) => draftId)).toEqual([
      "target",
      "target",
      "target",
      "target",
    ]);

    expect(await joinModel(anna, input)).toMatchObject({ draftId: "target" });
    expect(await readDraft("target")).toMatchObject({ revision: 2 });
  });
});

describe("findExistingModels", () => {
  it("finds the product, the drafts with its new colors and the old product, whatever the spelling", async () => {
    await publishedModel();
    await savedDraft("adds", { ...torven, addsColorTo: "product-1" });
    await savedDraft("separate", torven);
    await savedDraft("waits", { ...torven, waitsForDraft: "separate" });
    // Its publication has made the offer, so the product stands for it.
    await savedDraft("published", {
      ...torven,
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
