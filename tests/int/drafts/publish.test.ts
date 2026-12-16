import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import type { ProductDraft } from "@/modules/drafts/schemas";
import {
  closeDraft,
  confirmReplacement,
  deleteDraft,
  postponeColor,
  publishDraft,
  restoreCutout,
  saveDraftStage,
} from "@/modules/drafts/server/service";
import { readDraft, readPhotosOf } from "@/modules/drafts/server/store";
import { stageDataOf } from "@/modules/drafts/transitions";
import type { OfferWithId } from "@/modules/offers/schemas";
import type { Actor } from "@/server/auth/permissions";
import {
  claimItem,
  markActionResolved,
  readItems,
  readSummaries,
  readSummary,
  saveItemResult,
} from "@/server/background-actions/store";
import { adminDB, adminStorage } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import {
  basisOf,
  completeDraft as completeDraftOf,
  hasFile,
  savedPhoto,
} from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { readStored, runPublication } from "../../drivers/offers";
import { connectFakeAllegro } from "../../drivers/orders";
import { buildSizingTable } from "../../fixtures/category";
import { buildOffer } from "../../fixtures/offer";
import { buildProduct } from "../../fixtures/product";
import { isolateTests } from "../../support/intTests";
import { withRequest } from "../../support/shims/next/request-context";

// A mistake here is a second offer on the live account, a wrong one, or lost photos.

isolateTests();

const draftId = "draft-1";
let anna: Actor;

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  anna = await panelUser("Anna");
  await connectFakeAllegro();
});

const completeDraft = (change?: Partial<ProductDraft>) =>
  completeDraftOf(draftId, change);

const input = (change: Partial<Parameters<typeof publishDraft>[1]> = {}) => ({
  draftId,
  actionId: randomUUID(),
  ...basisOf(),
  ...change,
});

/** "Wystaw" again in a card that was opened anew. */
const publishAgain = async (id = draftId) => {
  const draft = await readDraft(id);
  const next = input({ draftId: id, ...basisOf(draft?.revision) });
  await withRequest({}, () => publishDraft(anna, next));
  return next.actionId;
};

const all = async <T>(collection: "products" | "offers"): Promise<T[]> =>
  (await adminDB.collection(collection).get()).docs.map(
    (doc) => ({ ...doc.data(), id: doc.id }) as T,
  );
const exists = async (path: string) =>
  (await adminStorage.bucket().file(path).exists())[0];
const publicationOf = async (id = draftId) => {
  const draft = await readDraft(id);
  if (!draft?.publication) throw new Error("The draft was not published");
  return draft.publication;
};
const refused = (code: string, message?: string) =>
  expect.objectContaining({
    code,
    ...(message ? { message: expect.stringContaining(message) } : {}),
  });

describe("a new model", () => {
  it("gets one product, one offer per color and size in stock, its photos, and then the draft goes", async () => {
    const draft = await completeDraft();
    const [first, second] = draft.colors;
    const [thumb, photo] = first.photoIds;
    await savedPhoto(thumb, {
      draftId,
      rawPath: undefined,
      ai: { kind: "thumb", format: "square" },
      versions: [{ id: "upload", path: `drafts/${thumb}/raw.jpg`, kind: "ai" }],
      versionId: "upload",
    });
    const version = `drafts/${photo}/versions/v1.png`;
    await adminStorage.bucket().file(version).save("cut");
    await savedPhoto(photo, {
      draftId,
      versions: [{ id: "v1", path: version, kind: "cutout" }],
      versionId: "v1",
    });

    const click = input();
    await publishDraft(anna, click);
    expect(fake.allegroOffers.size).toBe(0);
    const { productId, offers } = await publicationOf();
    expect(
      await readStored<ProductWithId>("products", productId),
    ).toMatchObject({
      creationStage: "postOffer",
      brand: draft.brand,
      rootCategory: "obuwie męskie",
      responsibleProducer: { AL1: "Producent" },
      description: draft.description.map(({ row }) => row),
    });
    expect(
      await readStored<OfferWithId>("offers", offers[second.id].offerId),
    ).toMatchObject({
      title: second.title,
      SKU: offers[second.id].SKU,
      availability: { "38": { value: "2" }, "39": { value: "0" } },
      sellingPrices: {
        AL1: Number(draft.offerSettings.prices.AL1).toFixed(2),
      },
    });

    await runPublication(click.actionId);
    expect(fake.allegroOffers.size).toBe(draft.colors.length);
    const product = await readStored<ProductWithId>("products", productId);
    expect(product?.creationStage).toBe("done");
    expect(product?.offersIds).toEqual(
      Object.fromEntries(
        draft.colors.map((c) => [variantName(c), offers[c.id].offerId]),
      ),
    );

    const name = variantName(first);
    const edited = product?.editedPhotos?.filter(
      ({ colorVariantName }) => colorVariantName === name,
    );
    expect(edited).toHaveLength(first.photoIds.length);
    expect(edited?.map((p) => p.isAiCoCreated)).toEqual([
      true,
      ...first.photoIds.slice(1).map(() => undefined),
    ]);
    const bucket = adminStorage.bucket();
    const [cut] = await bucket.file(edited?.[1].filePath ?? "").download();
    expect(cut.toString()).toBe("cut");
    const raw = product?.rawPhotos?.filter(
      ({ colorVariantName }) => colorVariantName === name,
    );
    // The AI photo has no raw file.
    expect(raw).toHaveLength(first.photoIds.length - 1);
    expect(raw?.[0].filePath).toMatch(
      `products/raw-photos/obuwie/${productId}/${name}/`,
    );
    expect(
      (await bucket.file(raw?.[0].filePath ?? "").download())[0].toString(),
    ).toBe("jpg");

    expect(await readDraft(draftId)).toBeNull();
    expect(await readPhotosOf("draftId", draftId)).toEqual([]);
    expect(await hasFile(photo)).toBe(false);
    // Delivered again.
    await closeDraft({ draftId });
  });

  it("is refused while anything is missing, and then nothing is made", async () => {
    const { colors } = await completeDraft();
    await completeDraft({
      colors: colors.map((color) => ({ ...color, title: "" })),
    });
    await expect(publishDraft(anna, input())).rejects.toEqual(
      refused("INVALID", "brak tytułu"),
    );
    expect(await all("products")).toEqual([]);
    expect((await readDraft(draftId))?.publication).toBeUndefined();
  });
});

describe("an interrupted 'Wystaw'", () => {
  const cutOff = () => Promise.reject(new Error("cut off"));
  /** 1: the ids, 2: the product, 3: the offers. */
  const failTransaction = (failing: number) => {
    const real = adminDB.runTransaction.bind(adminDB);
    let calls = 0;
    return vi
      .spyOn(adminDB, "runTransaction")
      .mockImplementation((...args) =>
        ++calls === failing ? cutOff() : real(...args),
      );
  };
  const interrupt = {
    "the photos": () => failTransaction(2),
    "the product": () => failTransaction(3),
    // Redis refuses the new action.
    "the offers": () => {
      const real = globalThis.fetch;
      return vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, init) =>
          String(init?.body).includes("Wystawianie: ")
            ? Response.json({ error: "cut off" }, { status: 500 })
            : real(url, init),
        );
    },
  };

  it.each(Object.keys(interrupt) as Array<keyof typeof interrupt>)(
    "after %s goes on with the same ids, also in a new card",
    async (step) => {
      const { colors } = await completeDraft();
      const click = input();
      const spy = interrupt[step]();
      await expect(publishDraft(anna, click)).rejects.toThrow("cut off");
      spy.mockRestore();
      const before = await publicationOf();

      // The same window repeats the click with the same ids; another one has new ones.
      if (step === "the product") await publishDraft(anna, click);
      else click.actionId = await publishAgain();

      const after = await publicationOf();
      expect(after.offers).toEqual(before.offers);
      expect(after.productId).toBe(before.productId);
      expect(await all("products")).toHaveLength(1);
      expect(
        (await all<OfferWithId>("offers")).map(({ SKU }) => SKU).sort(),
      ).toEqual(
        Object.values(before.offers)
          .map(({ SKU }) => SKU)
          .sort(),
      );
      await runPublication(click.actionId);
      expect(fake.allegroOffers.size).toBe(colors.length);
      expect(await readDraft(draftId)).toBeNull();
    },
  );

  it("a click repeated after everything is made and the draft is gone makes nothing more", async () => {
    const { colors } = await completeDraft();
    const click = input();
    await publishDraft(anna, click);
    await runPublication(click.actionId);
    expect(await readDraft(draftId)).toBeNull();

    await publishDraft(anna, click);
    expect(await readSummaries()).toHaveLength(1);
    expect(await all("offers")).toHaveLength(colors.length);
    await expect(publishDraft(anna, input())).rejects.toEqual(
      refused("NOT_FOUND"),
    );
  });

  it("two clicks at once start one action, and another window is refused", async () => {
    const { colors } = await completeDraft();
    const click = input();
    const answers = await Promise.allSettled([
      publishDraft(anna, click),
      publishDraft(anna, click),
      publishDraft(anna, input()),
    ]);
    expect(answers[0].status).toBe(answers[1].status);
    expect(answers[2].status).not.toBe(answers[0].status);
    const [action, ...others] = await readSummaries();
    expect(others).toEqual([]);
    expect(action.total).toBe(colors.length);
    expect(await all("products")).toHaveLength(1);
    expect(await all("offers")).toHaveLength(colors.length);
  });
});

describe("after a publication", () => {
  const rename = async (title: string) => {
    const draft = await readDraft(draftId);
    if (!draft) throw new Error("no draft");
    const data = stageDataOf(draft, "titles");
    return saveDraftStage(anna, {
      draftId,
      ...basisOf(draft.revision),
      change: {
        stage: "titles",
        data: { ...data, colors: data.colors.map((c) => ({ ...c, title })) },
      },
    });
  };

  it("refuses every change while it runs, when an offer exists and when nobody knows", async () => {
    const { colors } = await completeDraft();
    const click = input();
    await publishDraft(anna, click);
    const { offers } = await publicationOf();
    const revision = (await readDraft(draftId))?.revision;
    const expectRefusals = async (message: string) => {
      const conflict = refused("CONFLICT", message);
      await expect(rename("Trampki damskie Torven")).rejects.toEqual(conflict);
      await expect(
        postponeColor(anna, {
          draftId,
          colorId: colors[0].id,
          ...basisOf(revision),
        }),
      ).rejects.toEqual(conflict);
      await expect(deleteDraft(anna, { draftId })).rejects.toEqual(conflict);
    };

    await expectRefusals("jest publikowany");
    await expect(publishDraft(anna, input(basisOf(revision)))).rejects.toEqual(
      refused("CONFLICT", "jest publikowany"),
    );

    for (const { title } of colors) fake.refusedOffers.add(`${title} 38`);
    const [key, ...others] = (await readItems(click.actionId)).map(
      (item) => item.key,
    );
    await runPublication(click.actionId, others);
    const ref = { id: click.actionId, type: "offers.publish" };
    const now = Date.now();
    await claimItem(ref, key, { now, deadline: now + 1000, claimId: "c" });
    await saveItemResult(
      ref,
      key,
      { state: "needs_check", reason: "?" },
      { claimId: "c" },
      now,
    );
    await expectRefusals("Nie wiadomo, czy oferta powstała");
    await markActionResolved(click.actionId, { id: "a", name: "Anna" }, now);
    await expectRefusals("Nie wiadomo, czy oferta powstała");

    await adminDB
      .collection("offers")
      .doc(offers[colors[0].id].offerId)
      .update({ allegroOffersIds: { AL1: { "38": "777" } } });
    await expectRefusals("Część ofert już działa");
  });

  it("'Wznów publikację' makes only the missing offers and does not copy the draft over the live ones", async () => {
    const { colors } = await completeDraft();
    const refusedTitle = `${colors[1].title} 38`;
    fake.refusedOffers.add(refusedTitle);
    const click = input();
    await publishDraft(anna, click);
    await runPublication(click.actionId);
    expect(fake.allegroOffers.size).toBe(colors.length - 1);
    // The lost answer comes again, but another click with the ended action must not look like a success.
    await expect(publishDraft(anna, click)).resolves.toBeDefined();
    await expect(
      publishDraft(anna, { ...click, ...basisOf(2) }),
    ).rejects.toEqual(refused("CONFLICT", "już się zakończyła"));
    const { offers } = await publicationOf();
    const live = adminDB.collection("offers").doc(offers[colors[0].id].offerId);
    await live.update({ "availability.38.value": "1" });

    await markActionResolved(
      click.actionId,
      { id: "a", name: "Anna" },
      Date.now(),
    );
    fake.refusedOffers.clear();
    const actionId = await publishAgain();

    expect((await readSummary(actionId))?.total).toBe(1);
    expect((await live.get()).get("availability.38.value")).toBe("1");
    await runPublication(actionId);
    expect(fake.allegroOffers.size).toBe(colors.length);
    expect(await readDraft(draftId)).toBeNull();
  });

  it("that made nothing, a change of the draft takes back its documents, so 'Ponów' cannot publish the old data", async () => {
    const { colors } = await completeDraft();
    for (const { title } of colors) fake.refusedOffers.add(`${title} 38`);
    const click = input();
    await publishDraft(anna, click);
    await runPublication(click.actionId);
    const before = await publicationOf();

    await rename("Trampki damskie Torven");
    expect(await all("offers")).toEqual([]);
    expect((await readSummary(click.actionId))?.state).toBe("resolved");

    fake.refusedOffers.clear();
    const draft = await readDraft(draftId);
    expect(draft?.doneStages).toContain("titles");
    await runPublication(await publishAgain());
    expect(
      (await all<OfferWithId>("offers")).map(({ SKU, title }) => [SKU, title]),
    ).toEqual(
      expect.arrayContaining(
        Object.values(before.offers).map(({ SKU }) => [
          SKU,
          "Trampki damskie Torven",
        ]),
      ),
    );
  });

  it("that made nothing, a replaced or restored photo does the same, so 'Ponów' cannot publish the old file", async () => {
    const { colors } = await completeDraft();
    const [photoId] = colors[0].photoIds;
    const file = (versionId: string) =>
      `drafts/${photoId}/versions/${versionId}.jpg`;
    for (const name of ["cutout", "by-hand"])
      await adminStorage.bucket().file(file(name)).save(name);
    await savedPhoto(photoId, {
      draftId,
      versions: [{ id: "cutout", path: file("cutout"), kind: "cutout" }],
      versionId: "cutout",
    });
    for (const { title } of colors) fake.refusedOffers.add(`${title} 38`);
    const click = input();
    await publishDraft(anna, click);

    const replacement = {
      photoId,
      versionId: "by-hand",
      contentType: "image/jpeg" as const,
    };
    await expect(confirmReplacement(anna, replacement)).rejects.toEqual(
      refused("CONFLICT", "jest publikowany"),
    );
    await runPublication(click.actionId);

    await confirmReplacement(anna, replacement);
    expect(await all("offers")).toEqual([]);
    expect((await readSummary(click.actionId))?.state).toBe("resolved");

    const second = await publishAgain();
    await runPublication(second);
    expect(await all("offers")).not.toEqual([]);
    await restoreCutout(anna, { photoId });
    expect(await all("offers")).toEqual([]);
    expect((await readSummary(second))?.state).toBe("resolved");
  });

  it("that made nothing, deleting the draft deletes its product, offers and copies", async () => {
    const { colors } = await completeDraft();
    for (const { title } of colors) fake.refusedOffers.add(`${title} 38`);
    const click = input();
    await publishDraft(anna, click);
    await runPublication(click.actionId);
    const [product] = await all<ProductWithId>("products");

    await deleteDraft(anna, { draftId });

    expect(await all("products")).toEqual([]);
    expect(await all("offers")).toEqual([]);
    expect(await readDraft(draftId)).toBeNull();
    const [files] = await adminStorage.bucket().getFiles({
      prefix: "products/",
    });
    expect(files.filter((f) => f.name.includes(product.id))).toEqual([]);
  });
});

describe("closing the draft", () => {
  it("restores a missing copy, and keeps the draft when it cannot", async () => {
    const { colors } = await completeDraft();
    const click = input();
    await publishDraft(anna, click);
    const keys = (await readItems(click.actionId)).map(({ key }) => key);
    await runPublication(click.actionId, keys.slice(1));
    const [product] = await all<ProductWithId>("products");
    const [lost] = product.editedPhotos ?? [];
    const source = adminStorage
      .bucket()
      .file(`drafts/${colors[0].photoIds[0]}/raw.jpg`);
    await adminStorage.bucket().file(lost.filePath).delete();
    await source.delete();

    await runPublication(click.actionId, keys.slice(0, 1));
    expect((await readSummary(click.actionId))?.state).toBe("succeeded");
    expect(await readDraft(draftId)).not.toBeNull();

    await source.save("jpg");
    await publishAgain();
    expect(await readDraft(draftId)).toBeNull();
    expect(await exists(lost.filePath)).toBe(true);
  });
});

describe("a new color", () => {
  it("put aside waits for the model, then gets its current data and is added to it", async () => {
    const { colors } = await completeDraft();
    const color = colors[2];
    const { newDraftId } = await postponeColor(anna, {
      draftId,
      colorId: color.id,
      ...basisOf(),
    });
    await expect(
      publishDraft(anna, input({ draftId: newDraftId })),
    ).rejects.toEqual(refused("INVALID", "czeka na wystawienie modelu"));

    // The table of the model changes while the color waits.
    await adminDB
      .collection("sizingTables")
      .doc("other")
      .set(
        buildSizingTable({
          name: "Inna",
          allegroId: "size-table-2",
          insoleLengths: [{ size: "38", insoleLength: 25 }],
        }),
      );
    const main = await readDraft(draftId);
    if (!main) throw new Error("no draft");
    const data = stageDataOf(main, "basics");
    await saveDraftStage(anna, {
      draftId,
      ...basisOf(main.revision),
      change: {
        stage: "basics",
        data: { ...data, basics: { ...data.basics, sizingTableId: "other" } },
      },
    });
    await runPublication(await publishAgain());

    const [model] = await all<ProductWithId>("products");
    const waiting = await readDraft(newDraftId);
    expect(waiting).toMatchObject({
      addsColorTo: model.id,
      basics: { sizingTableId: "other" },
      parameters: model.parameters,
    });
    expect(waiting?.waitsForDraft).toBeUndefined();

    await runPublication(await publishAgain(newDraftId));
    const [product, ...others] = await all<ProductWithId>("products");
    expect(others).toEqual([]);
    expect(Object.keys(product.offersIds ?? {}).sort()).toEqual(
      colors.map(variantName).sort(),
    );
    expect(fake.allegroOffers.size).toBe(colors.length);
    expect(await readDraft(newDraftId)).toBeNull();
  });

  it("of a model in the shop touches none of its other colors, also when it is given up", async () => {
    const { colors, description, parameters } = await completeDraft();
    const offer = buildOffer({
      productId: "model",
      colorVariantName: "szary",
      SKU: "OLD1",
      // No Allegro offer: it is not a part of this publication.
      availability: { "38": { value: "5" }, "39": { value: "0" } },
    });
    await adminDB
      .collection("offers")
      .doc("old")
      .set({ ...offer, id: "old" });
    const model = buildProduct({
      colorVariants: [{ color: "szary" }],
      offersIds: { szary: "old" },
      SKU: { szary: "OLD1" },
      editedPhotos: [{ colorVariantName: "szary", filePath: "old.jpg" }],
      rawPhotos: [],
      categoryId: "category",
      sizingTableId: "sizing",
      responsibleProducer: { AL1: "Producent" },
      parameters,
      description: description.map(({ row }) => row),
    });
    await adminDB.collection("products").doc("model").set(model);
    await completeDraft({ addsColorTo: "model", colors: [colors[0]] });

    fake.refusedOffers.add(`${colors[0].title} 38`);
    const click = input();
    await publishDraft(anna, click);
    expect((await readSummary(click.actionId))?.total).toBe(1);
    await runPublication(click.actionId);
    await deleteDraft(anna, { draftId });
    expect(await readStored("products", "model")).toEqual({
      ...model,
      id: "model",
    });
    expect((await all("offers")).length).toBe(1);

    await completeDraft({ addsColorTo: "model", colors: [colors[0]] });
    fake.refusedOffers.clear();
    const again = input();
    await publishDraft(anna, again);
    await runPublication(again.actionId);
    const product = await readStored<ProductWithId>("products", "model");
    expect(product?.offersIds).toMatchObject({
      szary: "old",
      [variantName(colors[0])]: expect.any(String),
    });
    expect(product?.editedPhotos?.[0].filePath).toBe("old.jpg");
    expect(await readStored("offers", "old")).toEqual({ ...offer, id: "old" });
    expect(await readDraft(draftId)).toBeNull();
  });
});
