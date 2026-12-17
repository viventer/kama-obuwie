import "server-only";

import type { Description } from "@/modules/catalog/schemas";
import {
  getCategory,
  getProduct,
  getShoeColors,
  listAllegroParameters,
  listCategories,
  listSizingTables,
} from "@/modules/catalog/server/queries";
import {
  getAllegroOfferOptions,
  getAllegroResponsibleProducers,
} from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import { logError } from "@/server/errors";
import { variantName } from "../colors";
import { sectionText } from "../description";
import type {
  PhotoImport,
  PhotoImportWithId,
  ProductDraft,
  ProductDraftWithId,
} from "../schemas";
import { inheritsModel } from "../stages";
import type {
  CategoryParameters,
  DraftCardData,
  DraftCardLists,
  DraftListData,
  ImportData,
} from "../types";
import { readLocks } from "./lock";
import { readPublication } from "./publicationView";
import { withUrls } from "./storage";
import {
  draftOf,
  drafts,
  photoImports,
  readDraft,
  readImport,
  readPhotos,
  readPhotosOf,
} from "./store";

/** Null when Allegro does not answer, so the rest of the page still works (spec §8). */
async function unlessSilent<T>(
  name: string,
  read: Promise<T>,
): Promise<T | null> {
  return read.catch((error: unknown) => {
    logError(`drafts.${name}`, error);
    return null;
  });
}

/** Newest change first. */
export async function getDraftList(actor: Actor): Promise<DraftListData> {
  authorize(actor, "panel.access");
  const [draftDocs, importDocs] = await Promise.all([
    drafts().orderBy("updatedAt", "desc").get(),
    photoImports().orderBy("updatedAt", "desc").get(),
  ]);
  const allDrafts: ProductDraftWithId[] = draftDocs.docs.map((doc) => ({
    ...(doc.data() as ProductDraft),
    id: doc.id,
  }));
  const allImports: PhotoImportWithId[] = importDocs.docs.map((doc) => ({
    ...(doc.data() as PhotoImport),
    id: doc.id,
  }));

  const firstPhotos = (draft: ProductDraftWithId) =>
    draft.colors.map(({ photoIds }) => photoIds[0]);
  const [photos, draftLocks, importLocks] = await Promise.all([
    readPhotos([
      ...new Set(
        allDrafts.flatMap(firstPhotos).filter((id) => id !== undefined),
      ),
    ]),
    readLocks(
      actor,
      allDrafts.map(({ id }) => id),
    ),
    readLocks(
      actor,
      allImports.map(({ id }) => id),
    ),
  ]);
  const thumbOf = async (photoId: string | undefined) => {
    const photo = photoId ? photos.get(photoId) : undefined;
    return photo ? (await withUrls(photo)).thumbUrl : null;
  };

  return {
    drafts: await Promise.all(
      allDrafts.map(async (draft, index) => ({
        draft,
        thumbUrls: await Promise.all(firstPhotos(draft).map(thumbOf)),
        lock: draftLocks[index] ?? null,
        publication: await readPublication(draft),
      })),
    ),
    imports: await Promise.all(
      allImports.map(async (photoImport, index) => ({
        import: photoImport,
        author: await personOf({
          kind: "user",
          userId: photoImport.createdBy,
          role: "VERIFIED",
        }),
        lock: importLocks[index] ?? null,
        photoCount: photoImport.cards
          .flatMap(({ groups }) => groups)
          .reduce((sum, { photoIds }) => sum + photoIds.length, 0),
      })),
    ),
  };
}

/** A draft whose description can be taken into another one. */
export type DraftDescription = {
  id: string;
  brand: string;
  manufacturerCode: string;
  categoryId?: string;
  thumbUrl: string | null;
  rows: Description;
};

/**
 * The other drafts with a text in their description, newest change first. Without those whose description is in the
 * list of models already: a color of a model has a copy of it, and a draft with an offer is a model.
 */
export async function getDraftDescriptions(
  actor: Actor,
  { draftId }: { draftId: string },
): Promise<DraftDescription[]> {
  authorize(actor, "panel.access");
  const { docs } = await drafts().orderBy("updatedAt", "desc").get();
  const written = docs
    .map(draftOf)
    .filter(
      (draft) =>
        draft.id !== draftId &&
        !inheritsModel(draft) &&
        draft.description.some((section) => sectionText(section) === "written"),
    );
  const offered = await Promise.all(
    written.map((draft) => hasOffer(actor, draft)),
  );
  const listed = written.filter((_, index) => !offered[index]);
  const photos = await readPhotos(
    listed.flatMap(({ colors }) => colors[0]?.photoIds.slice(0, 1) ?? []),
  );

  return Promise.all(
    listed.map(async (draft) => {
      const photo = photos.get(draft.colors[0]?.photoIds[0] ?? "");
      return {
        id: draft.id,
        brand: draft.brand,
        manufacturerCode: draft.manufacturerCode,
        categoryId: draft.categoryId,
        thumbUrl: photo ? (await withUrls(photo)).thumbUrl : null,
        rows: draft.description.map(({ row }) => row),
      };
    }),
  );
}

/** A publication makes the product first. The draft is a model only once one of its colors has an offer. */
async function hasOffer(
  actor: Actor,
  { publication, colors }: ProductDraftWithId,
): Promise<boolean> {
  if (!publication) return false;
  const product = await getProduct(actor, publication.productId);
  return colors.some((color) => product?.offersIds?.[variantName(color)]);
}

/** Null when the import does not exist. Photos of approved models are left out. */
export async function getImport(
  actor: Actor,
  id: string,
): Promise<ImportData | null> {
  authorize(actor, "panel.access");
  const photoImport = await readImport(id);
  if (!photoImport) return null;
  const [photos, [lock], colors] = await Promise.all([
    readPhotosOf("importId", id),
    readLocks(actor, [id]),
    getShoeColors(actor),
  ]);
  return {
    import: photoImport,
    photos: await Promise.all(
      photos.filter(({ draftId }) => !draftId).map(withUrls),
    ),
    lock: lock ?? null,
    colors,
  };
}

/** Null when the draft does not exist. */
export async function getDraftCard(
  actor: Actor,
  id: string,
): Promise<DraftCardData | null> {
  authorize(actor, "panel.access");
  const draft = await readDraft(id);
  if (!draft) return null;
  const [photos, [lock], lists, parameters, publication] = await Promise.all([
    readPhotosOf("draftId", id).then((all) => Promise.all(all.map(withUrls))),
    readLocks(actor, [id]),
    readLists(actor),
    draft.categoryId
      ? getCategoryParameters(actor, { categoryId: draft.categoryId })
      : null,
    readPublication(draft),
  ]);
  return { draft, photos, lock: lock ?? null, lists, parameters, publication };
}

async function readLists(actor: Actor): Promise<DraftCardLists> {
  const [sizingTables, categories, producers, saleTerms] = await Promise.all([
    listSizingTables(actor),
    listCategories(actor),
    unlessSilent("producers", getAllegroResponsibleProducers(actor)),
    unlessSilent("saleTerms", getAllegroOfferOptions(actor)),
  ]);
  return {
    sizingTables,
    categories,
    // The query gives an empty list when Allegro refuses.
    producers: producers?.length ? producers : null,
    saleTerms,
  };
}

/** The parameters of a category of the shop, for its Allegro category. */
export async function getCategoryParameters(
  actor: Actor,
  { categoryId }: { categoryId: string },
): Promise<CategoryParameters> {
  authorize(actor, "panel.access");
  const category = await getCategory(actor, categoryId);
  return {
    categoryId,
    parameters: category
      ? await unlessSilent(
          "parameters",
          listAllegroParameters(actor, category.allegroCategoryId),
        )
      : null,
  };
}
