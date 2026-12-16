import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { retryItems } from "@/modules/background-actions/server/service";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import type { ProductDraft, StageChange } from "@/modules/drafts/schemas";
import { addPhotoVersion } from "@/modules/drafts/server/photos";
import {
  discardFix,
  publishDraft,
  saveFix,
} from "@/modules/drafts/server/service";
import { readDraft, readPhotos } from "@/modules/drafts/server/store";
import { stageDataOf } from "@/modules/drafts/transitions";
import type { Actor } from "@/server/auth/permissions";
import { readItems } from "@/server/background-actions/store";
import { adminDB, adminStorage } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import { basisOf, completeDraft, savedPhoto } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { readStored, runPublication } from "../../drivers/offers";
import { connectFakeAllegro } from "../../drivers/orders";
import { isolateTests } from "../../support/intTests";
import { withRequest } from "../../support/shims/next/request-context";

// The correction after "Wystaw" (K34). A mistake here changes live offers.

isolateTests();

const draftId = "draft-1";
let anna: Actor;
let draft: ProductDraft;
let actionId: string;

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  anna = await panelUser("Anna");
  await connectFakeAllegro();
  draft = await completeDraft(draftId);
  actionId = randomUUID();
  // "Ponów" searches Allegro twice, 30 s apart.
  const setRealTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    callback: () => void,
    ms?: number,
  ) => setRealTimeout(callback, ms === 30_000 ? 0 : ms)) as typeof setTimeout);
});

/** Allegro refuses the offers of the first `count` colors. */
async function publishWithRefused(count: number): Promise<void> {
  for (const { title } of draft.colors.slice(0, count))
    fake.refusedOffers.add(`${title} 38`);
  await publishDraft(anna, { draftId, actionId, ...basisOf() });
  await runPublication(actionId);
  expect(fake.allegroOffers.size).toBe(draft.colors.length - count);
}

async function fix(field: string, ...changes: StageChange[]) {
  const { revision } = (await readDraft(draftId)) ?? { revision: 0 };
  const input = { draftId, field, changes, ...basisOf(revision) };
  const { warnings } = await withRequest({}, () => saveFix(anna, input));
  expect(warnings).toEqual([]);
}

const titles = (
  change: (title: string, index: number) => string,
): StageChange => {
  const data = stageDataOf(draft, "titles");
  return {
    stage: "titles",
    data: {
      ...data,
      colors: data.colors.map((color, index) => ({
        ...color,
        title: change(color.title, index),
      })),
    },
  };
};

const offerOf = async (index: number) => {
  const publication = (await readDraft(draftId))?.publication;
  const id = publication?.offers[draft.colors[index].id].offerId ?? "";
  return adminDB.collection("offers").doc(id);
};
const liveBodies = () => [...fake.allegroOffers.values()] as object[];

const retry = async () => {
  const keys = (await readItems(actionId))
    .filter(({ state }) => state === "data_error")
    .map(({ key }) => key);
  await retryItems(anna, { actionId, keys });
  await runPublication(actionId, keys);
};

const NEW_TITLE = "Poprawiony tytuł modelu";

it("before the first offer it changes everything, and 'Ponów' publishes the corrected data", async () => {
  await publishWithRefused(draft.colors.length);
  const publish = stageDataOf(draft, "publish");

  await fix(
    "all",
    titles((_, index) => `${NEW_TITLE} ${index}`),
    {
      stage: "publish",
      data: { ...publish, prices: { ...publish.prices, AL1: "321" } },
    },
  );

  await retry();
  expect(liveBodies()).toHaveLength(draft.colors.length);
  for (const body of liveBodies())
    expect(body).toMatchObject({
      sellingMode: { price: { amount: "321.00" } },
      productSet: [{ product: { name: expect.stringContaining(NEW_TITLE) } }],
    });
  expect(await readDraft(draftId)).toBeNull();
});

it("is refused when 'Ponów' made an offer while it was being saved", async () => {
  await publishWithRefused(draft.colors.length);
  const publish = stageDataOf(draft, "publish");
  const keys = (await readItems(actionId)).map(({ key }) => key);
  fake.refusedOffers.clear();
  // The state was read before the photos are copied.
  const prototype = Object.getPrototypeOf(adminStorage.bucket().file("any"));
  const copy = prototype.copy;
  vi.spyOn(prototype, "copy").mockImplementationOnce(async function (
    this: unknown,
    target: unknown,
  ) {
    await retryItems(anna, { actionId, keys });
    await runPublication(actionId, keys.slice(0, 1));
    return copy.call(this, target);
  });

  await expect(
    fix("all", {
      stage: "publish",
      data: { ...publish, prices: { ...publish.prices, AL1: "321" } },
    }),
  ).rejects.toMatchObject({ code: "CONFLICT" });

  expect((await readDraft(draftId))?.offerSettings).toEqual(
    draft.offerSettings,
  );
  expect(liveBodies()).toHaveLength(1);
  for (const { filePath } of await adminDB
    .collection("products")
    .get()
    .then(({ docs }) => docs.flatMap((doc) => doc.get("editedPhotos"))))
    expect(await adminStorage.bucket().file(filePath).exists()).toEqual([true]);
});

it("after the first offer it changes only the wrong title and keeps what has been sold", async () => {
  await publishWithRefused(1);
  const sold = await offerOf(1);
  await sold.update({ "availability.38.value": "1" });
  const before = (await sold.get()).data();

  await fix(
    `title:${draft.colors[0].id}`,
    titles((title, index) => (index === 0 ? NEW_TITLE : title)),
  );

  expect((await (await offerOf(0)).get()).get("title")).toBe(NEW_TITLE);
  expect((await sold.get()).data()).toEqual(before);
  await retry();
  expect(liveBodies()).toHaveLength(draft.colors.length);
  expect(await readDraft(draftId)).toBeNull();
});

it("after the first offer any other change is refused and nothing is saved", async () => {
  await publishWithRefused(1);
  const photos = stageDataOf(draft, "photos");
  const basics = stageDataOf(draft, "basics");
  const refusals: Array<[field: string, change: StageChange]> = [
    [`title:${draft.colors[0].id}`, titles(() => NEW_TITLE)],
    [
      "sizingTableId",
      {
        stage: "basics",
        data: { ...basics, basics: { ...basics.basics, purchasePrice: 1 } },
      },
    ],
    [
      "all",
      {
        stage: "photos",
        data: {
          colors: photos.colors.map((color) => ({
            ...color,
            photoIds: color.photoIds.slice(0, -1),
          })),
        },
      },
    ],
  ];
  const requests = fake.requests.length;
  for (const [field, change] of refusals)
    await expect(fix(field, change)).rejects.toMatchObject({ code: "INVALID" });
  expect(
    fake.requests.slice(requests).filter(({ method }) => method !== "GET"),
  ).toEqual([]);
  expect((await readDraft(draftId))?.revision).toBe(2);
});

it("a correction of shared data goes to the live offers too", async () => {
  await publishWithRefused(1);
  const [color, live] = draft.colors;
  const parameters = stageDataOf(draft, "parameters");
  const { description } = draft;
  const text = "<p>Poprawiony opis modelu</p>";

  await fix("categoryId", {
    stage: "parameters",
    data: {
      ...parameters,
      parameters: { ...parameters.parameters, required: { Marka: "Torven" } },
    },
  });
  await fix("description", {
    stage: "description",
    data: {
      description: description.map((section) => {
        if (section.kind !== "text") return section;
        const elements = section.row.elements.map((element) =>
          element.content === undefined ? element : { content: text },
        );
        return { ...section, row: { ...section.row, elements } };
      }),
    },
  });

  const [body] = liveBodies();
  expect(JSON.stringify(body)).toContain("Poprawiony opis modelu");
  expect(JSON.stringify(body)).toContain("Torven");

  // "Podmień plikiem" gives the photo a new version, and the draft keeps its id.
  const photoId = live.photoIds[0];
  const path = `drafts/${photoId}/versions/v1.png`;
  await adminStorage.bucket().file(path).save("new");
  await savedPhoto(photoId, {
    draftId,
    versions: [{ id: "v1", path, kind: "replaced" }],
    versionId: "v1",
  });
  await fix(`photos:${live.id}`, {
    stage: "photos",
    data: stageDataOf(draft, "photos"),
  });
  const { productId = "" } = (await readDraft(draftId))?.publication ?? {};
  const product = await readStored<ProductWithId>("products", productId);
  const of = (name: string) =>
    product?.editedPhotos?.filter(
      ({ colorVariantName }) => colorVariantName === name,
    ) ?? [];
  expect(of(variantName(live))[0].filePath).toContain("v1.png");
  expect(of(variantName(color))).toHaveLength(color.photoIds.length);
  expect(JSON.stringify(liveBodies())).toContain("v1.png");
});

it("a discarded correction takes a replaced photo back to the file of the offers", async () => {
  await publishWithRefused(1);
  const [replaced, untouched] = draft.colors[0].photoIds;
  const before = await readPhotos([replaced, untouched]);
  const old = before.get(replaced);
  const path = `drafts/${replaced}/versions/v2.png`;
  await adminStorage.bucket().file(path).save("new");
  await addPhotoVersion(replaced, { id: "v2", path, kind: "replaced" });

  await discardFix(anna, { id: draftId, windowId: basisOf().windowId });

  const after = await readPhotos([replaced, untouched]);
  expect(after.get(replaced)?.versionId).toBe(old?.versionId);
  expect(after.get(replaced)?.versions).toHaveLength(
    (old?.versions.length ?? 0) + 1,
  );
  expect(after.get(untouched)).toEqual(before.get(untouched));
});
