import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { ApproveImport, SaveImport } from "../action-schemas";
import { initialDescription } from "../description";
import { findImportProblems } from "../importRules";
import { isNoBrand, modelKey } from "../modelKey";
import {
  type DraftColor,
  type DraftPhotoWithId,
  type ImportCard,
  type PhotoImport,
  PhotoImportSchema,
  type PhotoImportWithId,
  type ProductDraftWithId,
} from "../schemas";
import type { ApproveImportResult } from "../types";
import { settleCutout } from "./cutout";
import {
  lastProducerOf,
  type OpenModels,
  readOpenModels,
} from "./existingModels";
import { requireLock, userIdOf } from "./lock";
import { deleteFilesOfPhotos } from "./storage";
import {
  draftPhotos,
  drafts,
  importOf,
  photoImports,
  photoOf,
  readPhotos,
  toDocument,
} from "./store";
import { isRepeated, setDraft, written } from "./writes";

// The lock, `saveVerdict`, `lastSaveId` and the codes of refusals work as in `drafts.ts`.

/** An empty import. The browser then uploads photos to it and saves the groups. */
export async function createImport(actor: Actor): Promise<{ id: string }> {
  authorize(actor, "panel.access");
  const now = new Date().toISOString();
  const userId = userIdOf(actor);
  const created: PhotoImport = {
    revision: 1,
    cards: [],
    createdAt: now,
    createdBy: userId,
    updatedAt: now,
    updatedBy: userId,
  };
  const { id } = await photoImports().add(
    toDocument(PhotoImportSchema, created),
  );
  return { id };
}

const importIsGone = () =>
  new AppError("NOT_FOUND", "Tego importu już nie ma.");

const setImport = (
  transaction: FirebaseFirestore.Transaction,
  photoImport: PhotoImportWithId,
): void => {
  transaction.set(
    photoImports().doc(photoImport.id),
    toDocument(PhotoImportSchema, photoImport),
  );
};

const photoIdsOf = (cards: ImportCard[]): string[] =>
  cards.flatMap(({ groups }) => groups).flatMap(({ photoIds }) => photoIds);

/** Autosave of all cards. Refuses a photo of another import and a photo that is in two groups. */
export async function saveImport(
  actor: Actor,
  input: SaveImport,
): Promise<{ revision: number }> {
  authorize(actor, "panel.access");
  const { importId, cards } = input;
  await requireLock(actor, importId, input.windowId);
  /** Photos that this save takes out of the groups. */
  let removed: string[] = [];
  const answer = await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(photoImports().doc(importId));
    if (!doc.exists) throw importIsGone();
    const saved = importOf(doc);
    if (isRepeated(saved, input, "import")) return { revision: saved.revision };

    const photoIds = photoIdsOf(cards);
    if (new Set(photoIds).size !== photoIds.length)
      throw new AppError("INVALID", "Zdjęcie jest w dwóch grupach.");
    // Photos that are in the saved import were checked when they came.
    const known = new Set(photoIdsOf(saved.cards));
    const added = photoIds.filter((id) => !known.has(id));
    const photos = await readPhotos(added);
    const isOwn = (id: string) => {
      const photo = photos.get(id);
      return photo?.importId === importId && !photo.draftId;
    };
    if (!added.every(isOwn))
      throw new AppError("INVALID", "Zdjęcie nie należy do tego importu.");

    const kept = new Set(photoIds);
    removed = [...known].filter((id) => !kept.has(id));
    const next = { ...saved, cards, ...written(actor, saved, input.saveId) };
    setImport(transaction, next);
    return { revision: next.revision };
  });
  await settleCutout(actor, removed);
  return answer;
}

const colorsOf = (card: ImportCard): DraftColor[] =>
  card.groups.map(({ id, color, shade, additionalColor, photoIds }) => ({
    id,
    color,
    shade,
    additionalColor,
    photoIds,
    title: "",
  }));

/** The rules the window shows, for every chosen card at once. */
async function requireNoProblems(cards: ImportCard[]): Promise<void> {
  const photos = Object.fromEntries(await readPhotos(photoIdsOf(cards)));
  const refusals = cards.flatMap((card) => {
    const messages = findImportProblems(card, { photos }).map(
      ({ message }) => message,
    );
    if (messages.length === 0) return [];
    const name =
      [card.brand, card.manufacturerCode].filter(Boolean).join(" ") ||
      "Model bez nazwy";
    return [`${name}: ${[...new Set(messages)].join("; ")}.`];
  });
  if (refusals.length > 0) throw new AppError("INVALID", refusals.join(" "));
}

type NewDraft = Omit<
  ProductDraftWithId,
  "revision" | "lastSaveId" | "updatedAt" | "updatedBy"
>;

/** A new model. Brand and code are empty, unless the card is from an old import that has them: they come in the card. */
const newModel = (
  card: ImportCard,
  products: OpenModels["products"],
): NewDraft => {
  const brand = isNoBrand(card.brand ?? "") ? "" : (card.brand?.trim() ?? "");
  const manufacturerCode = card.manufacturerCode?.trim() ?? "";
  return {
    id: drafts().doc().id,
    brand,
    manufacturerCode,
    modelKey: modelKey(brand, manufacturerCode) ?? "",
    colors: colorsOf(card),
    basics: {
      purchasePrice: null,
      suggestedPrice: null,
      stockPerColor: false,
      stock: {},
    },
    parameters: { required: {}, optional: {} },
    responsibleProducer: brand ? lastProducerOf(brand, products) : undefined,
    features: [],
    description: initialDescription(() => crypto.randomUUID()),
    offerSettings: {
      // Absent: they follow the purchase price.
      prices: {},
      addToMerchantCenter: true,
    },
    doneStages: [],
    colorsToCheck: {},
  };
};

/** The answer to an approval that is written already, or null when there was none with this id. */
async function repeatedApproval(
  transaction: FirebaseFirestore.Transaction,
  saveId: string,
  photoImport: PhotoImportWithId | null,
): Promise<ApproveImportResult | null> {
  const { docs } = await transaction.get(
    drafts().where("lastSaveId", "==", saveId),
  );
  return docs.length > 0 || photoImport
    ? { draftIds: docs.map(({ id }) => id), import: photoImport }
    : null;
}

/**
 * Makes a new draft of every chosen card; the other ones stay in the import, and an import without cards is deleted.
 * One transaction per call: it reads the import and checks `findImportProblems` again. A draft has
 * `initialDescription` and, when the card has a brand, the producer of the last model of that brand. Joining colors to
 * an existing model is decided later, in the card.
 *
 * Photos get `draftId` and keep `importId`. Every draft made here gets `lastSaveId` = `saveId`, so a repeated call,
 * also when the import is gone already, finds them by it and gives the same answer.
 */
export async function approveImport(
  actor: Actor,
  input: ApproveImport,
): Promise<ApproveImportResult> {
  authorize(actor, "panel.access");
  const { importId, saveId } = input;
  await requireLock(actor, importId, input.windowId);
  const { leftPhotoIds, ...result } = await adminDB.runTransaction(
    async (transaction) => {
      const doc = await transaction.get(photoImports().doc(importId));
      const saved = doc.exists ? importOf(doc) : null;
      if (!saved || isRepeated(saved, input, "import")) {
        const answer = await repeatedApproval(transaction, saveId, saved);
        if (!answer) throw importIsGone();
        return { ...answer, leftPhotoIds: [] };
      }

      const chosen = new Set(input.cardIds);
      const cards = saved.cards.filter(({ id }) => chosen.has(id));
      if (cards.length !== chosen.size)
        throw new AppError(
          "INVALID",
          "Wybranego modelu nie ma już w imporcie. Odśwież stronę.",
        );
      await requireNoProblems(cards);
      // Only the producer of a brand needs the products.
      const models = cards.some(({ brand }) => brand?.trim())
        ? await readOpenModels([], transaction)
        : { drafts: [], products: [] };

      const created: ProductDraftWithId[] = [];
      const moved: Array<{ photoId: string; draftId: string }> = [];
      for (const card of cards) {
        const draft = {
          ...newModel(card, models.products),
          ...written(actor, { revision: 0 }, saveId),
        };
        created.push(draft);
        for (const photoId of photoIdsOf([card]))
          moved.push({ photoId, draftId: draft.id });
      }

      const left = saved.cards.filter(({ id }) => !chosen.has(id));
      const leftPhotoIds =
        left.length > 0
          ? []
          : (
              await photosOnlyIn(
                transaction,
                importId,
                new Set(moved.map(({ photoId }) => photoId)),
              )
            ).map(({ id }) => id);

      // Only writes from here.
      for (const draft of created) setDraft(transaction, draft);
      const updatedAt = new Date().toISOString();
      for (const { photoId, draftId } of moved)
        transaction.update(draftPhotos().doc(photoId), { draftId, updatedAt });
      const answer = { draftIds: created.map(({ id }) => id), leftPhotoIds };
      if (left.length === 0) {
        for (const id of leftPhotoIds)
          transaction.delete(draftPhotos().doc(id));
        transaction.delete(photoImports().doc(importId));
        return { ...answer, import: null };
      }
      const next = {
        ...saved,
        cards: left,
        ...written(actor, saved, saveId),
      };
      setImport(transaction, next);
      return { ...answer, import: next };
    },
  );
  await deleteFilesOfPhotos(leftPhotoIds);
  return result;
}

/** Photos of the import that are in no draft, e.g. removed ones. They go together with the import. */
async function photosOnlyIn(
  transaction: FirebaseFirestore.Transaction,
  importId: string,
  moved: Set<string> = new Set(),
): Promise<DraftPhotoWithId[]> {
  const { docs } = await transaction.get(
    draftPhotos().where("importId", "==", importId),
  );
  return docs
    .map(photoOf)
    .filter(({ id, draftId }) => !draftId && !moved.has(id));
}

/** Deletes the import, the photos that are in no draft and their files. Safe to repeat. */
export async function deleteImport(
  actor: Actor,
  { importId }: { importId: string },
): Promise<void> {
  authorize(actor, "panel.access");
  await requireLock(actor, importId);
  const photos = await adminDB.runTransaction(async (transaction) => {
    const found = await photosOnlyIn(transaction, importId);
    for (const { id } of found) transaction.delete(draftPhotos().doc(id));
    transaction.delete(photoImports().doc(importId));
    return found;
  });
  await settleCutout(actor, photos);
  await deleteFilesOfPhotos(photos.map(({ id }) => id));
}
