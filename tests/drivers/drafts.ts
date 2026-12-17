import { randomUUID } from "node:crypto";
import type { SaveBasis } from "@/modules/drafts/action-schemas";
import { cardFixtures } from "@/modules/drafts/fixtures";
import {
  type DraftPhoto,
  type ImportCard,
  type PhotoImport,
  PhotoImportSchema,
  type ProductDraft,
  ProductDraftSchema,
} from "@/modules/drafts/schemas";
import {
  draftPhotos,
  drafts,
  newPhotoDocument,
  photoImports,
  toDocument,
} from "@/modules/drafts/server/store";
import { adminDB, adminStorage } from "@/server/firebase";
import { buildCategory, buildSizingTable } from "../fixtures/category";

const AT = "2026-12-16T10:00:00.000Z";

/** A save of a new window that has seen this revision. */
export const basisOf = (revision = 1): SaveBasis => ({
  revision,
  saveId: randomUUID(),
  lostSaveIds: [],
  windowId: randomUUID(),
});

const filled = cardFixtures
  .map(({ data }) => data.draft)
  .find(
    ({ doneStages, colors, publication, addsColorTo, waitsForDraft }) =>
      doneStages.length === 5 &&
      colors.length === 3 &&
      !publication &&
      !addsColorTo &&
      !waitsForDraft,
  );

/** The filled in model of the mockup, revision 1, with a photo document and a file for every photo. */
export async function savedDraft(
  id: string,
  change: Partial<ProductDraft> = {},
): Promise<ProductDraft> {
  if (!filled) throw new Error("The fixtures have no filled in draft");
  const draft = { ...filled, revision: 1, ...change };
  await drafts().doc(id).set(toDocument(ProductDraftSchema, draft));
  for (const photoId of draft.colors.flatMap(({ photoIds }) => photoIds))
    await savedPhoto(photoId, { draftId: id });
  return draft;
}

export async function savedPhoto(
  id: string,
  change: Partial<DraftPhoto>,
): Promise<void> {
  const rawPath = `drafts/${id}/raw.jpg`;
  await Promise.all([
    draftPhotos()
      .doc(id)
      .set(
        newPhotoDocument({
          fileName: `${id}.jpg`,
          takenAt: AT,
          rawPath,
          thumbPath: `drafts/${id}/thumb.jpg`,
          versions: [],
          state: "ready",
          updatedAt: AT,
          ...change,
        }),
      ),
    adminStorage.bucket().file(rawPath).save("jpg"),
  ]);
}

/**
 * A draft that can be published: `colors.length` offers, because size 38 has 2 pairs and 39 none. Needs
 * `connectFakeAllegro`.
 */
export async function completeDraft(
  id: string,
  change: Partial<ProductDraft> = {},
): Promise<ProductDraft> {
  await seedLists();
  const { basics, offerSettings } = await savedDraft(id);
  return savedDraft(id, {
    categoryId: "category",
    responsibleProducer: "Producent",
    basics: {
      ...basics,
      sizingTableId: "sizing",
      stockPerColor: false,
      stock: { "38": 2, "39": 0 },
    },
    offerSettings: { ...offerSettings, addToMerchantCenter: false },
    ...change,
  });
}

async function seedLists(): Promise<void> {
  await adminDB.collection("categories").doc("category").set(buildCategory());
  await adminDB
    .collection("sizingTables")
    .doc("sizing")
    .set(buildSizingTable({ allegroId: "size-table-1" }));
}

export const hasFile = async (photoId: string): Promise<boolean> =>
  (await adminStorage.bucket().file(`drafts/${photoId}/raw.jpg`).exists())[0];

/** A model with one color, or with a color for each of the names. */
export const cardOf = (
  id: string,
  colors: string[],
  change: Partial<ImportCard> = {},
): ImportCard => ({
  id,
  brand: "Torven",
  manufacturerCode: "TR-90",
  decision: null,
  groups: colors.map((color) => {
    // Ids are ASCII: "b-bialy".
    const groupId = `${id}-${color.replace("ł", "l")}`;
    return {
      id: groupId,
      color,
      photoIds: [`${groupId}-1`, `${groupId}-2`],
    };
  }),
  ...change,
});

export async function savedImport(
  id: string,
  cards: ImportCard[],
): Promise<void> {
  const photoImport: PhotoImport = {
    revision: 1,
    cards,
    createdAt: AT,
    createdBy: "user-anna",
    updatedAt: AT,
    updatedBy: "user-anna",
  };
  await photoImports().doc(id).set(toDocument(PhotoImportSchema, photoImport));
  for (const photoId of cards
    .flatMap(({ groups }) => groups)
    .flatMap(({ photoIds }) => photoIds))
    await savedPhoto(photoId, { importId: id });
}
