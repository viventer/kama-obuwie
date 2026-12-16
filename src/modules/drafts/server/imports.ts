import "server-only";

import type { ProductWithId } from "@/modules/catalog/schemas";
import {
  getSizingTable,
  requireProduct,
} from "@/modules/catalog/server/queries";
import { getOffer } from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { ApproveImport, SaveImport } from "../action-schemas";
import { initialDescription, sectionsOf } from "../description";
import { type ExistingModel, findImportProblems } from "../importRules";
import { modelKey } from "../modelKey";
import {
  type DraftColor,
  type DraftOfferSettings,
  type DraftPhotoWithId,
  type ImportCard,
  type PhotoImport,
  PhotoImportSchema,
  type PhotoImportWithId,
  type ProductDraftWithId,
} from "../schemas";
import { joinColors } from "../transitions";
import type { ApproveImportResult } from "../types";
import { settleCutout } from "./cutout";
import { requireNobodyElse } from "./drafts";
import {
  imageOfProduct,
  lastProducerOf,
  type OpenModels,
  readLegacyModels,
  readOpenModels,
} from "./existingModels";
import { requireLock, userIdOf } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { deleteFilesOfPhotos, withUrls } from "./storage";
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

const keyOf = (card: ImportCard): string =>
  modelKey(card.brand, card.manufacturerCode) ?? "";

const colorsOf = (card: ImportCard): DraftColor[] =>
  card.groups.map(({ id, color, shade, additionalColor, photoIds }) => ({
    id,
    color,
    shade,
    additionalColor,
    photoIds,
    title: "",
  }));

/** The rules the window shows, for every chosen card at once, on the models as they are in this transaction. */
async function requireNoProblems(
  cards: ImportCard[],
  saved: PhotoImportWithId,
  models: OpenModels,
): Promise<void> {
  const photos = Object.fromEntries(await readPhotos(photoIdsOf(cards)));
  const refusals = cards.flatMap((card) => {
    const key = keyOf(card);
    const messages = findImportProblems(card, {
      photos,
      existing: key ? models.existing(key) : [],
      cards: saved.cards,
    }).map(({ message }) => message);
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

const newModel = (
  card: ImportCard,
  products: OpenModels["products"],
): NewDraft => ({
  id: drafts().doc().id,
  brand: card.brand.trim(),
  manufacturerCode: card.manufacturerCode.trim(),
  modelKey: keyOf(card),
  colors: colorsOf(card),
  basics: {
    purchasePrice: null,
    suggestedPrice: null,
    stockPerColor: false,
    stock: {},
  },
  parameters: { required: {}, optional: {} },
  responsibleProducer: lastProducerOf(card.brand, products),
  features: [],
  description: initialDescription(() => crypto.randomUUID()),
  offerSettings: {
    prices: { AL1: null, DTC: null },
    addToMerchantCenter: true,
  },
  doneStages: [],
  colorsToCheck: {},
});

/** Only new colors of a published model: everything else comes from it, and the prices are its first ones (spec §3). */
async function newColorsOf(
  actor: Actor,
  product: ProductWithId,
  card: ImportCard,
): Promise<NewDraft> {
  return {
    id: drafts().doc().id,
    brand: product.brand ?? "",
    manufacturerCode: product.manufacturerCode,
    modelKey: keyOf(card),
    addsColorTo: product.id,
    colors: colorsOf(card),
    basics: {
      purchasePrice: product.purchasePrice ?? null,
      suggestedPrice: product.suggestedPrice ?? null,
      sizingTableId: product.sizingTableId,
      stockPerColor: false,
      stock: {},
    },
    categoryId: product.categoryId,
    parameters: product.parameters ?? { required: {}, optional: {} },
    responsibleProducer: product.responsibleProducer?.AL1,
    features: product.features ?? [],
    otherInfo: product.otherInfo,
    description: sectionsOf(product.description ?? [], () =>
      crypto.randomUUID(),
    ),
    offerSettings: await firstOfferSettings(actor, product),
    // Both are inherited, so nobody can click "Gotowe" there.
    doneStages: ["parameters", "description"],
    colorsToCheck: {},
  };
}

async function firstOfferSettings(
  actor: Actor,
  { offersIds }: ProductWithId,
): Promise<DraftOfferSettings> {
  const [offerId] = Object.values(offersIds ?? {});
  // An old product has a list here.
  const offer =
    typeof offerId === "string" ? await getOffer(actor, offerId) : null;
  const priceOf = (channel: "AL1" | "DTC" | "POS") => {
    const price = offer?.initialSellingPrices?.[channel] ?? "";
    return /^\d+(\.\d{1,2})?$/.test(price) ? price : null;
  };
  return {
    // Without a price POS follows the suggested one.
    prices: {
      AL1: priceOf("AL1"),
      DTC: priceOf("DTC"),
      POS: priceOf("POS") ?? undefined,
    },
    shippingRateId: offer?.shippingRates?.AL1?.allegroId,
    returnPolicyId: offer?.returnPolicy?.AL1,
    impliedWarrantyId: offer?.impliedWarranty?.AL1,
    warrantyId: offer?.warranty?.AL1,
    addToMerchantCenter: true,
  };
}

/** `draft` can have colors of an earlier card of the same call already. */
async function withColorsOf(
  actor: Actor,
  draft: ProductDraftWithId,
  card: ImportCard,
): Promise<ProductDraftWithId> {
  const { sizingTableId } = draft.basics;
  return joinColors(draft, colorsOf(card), {
    sizingTable: sizingTableId
      ? await getSizingTable(actor, sizingTableId)
      : null,
    // Joining always takes back "Gotowe" in Zdjęcia, so nothing looks at the photos, and it changes no parameter: null
    // keeps that stage as it is without asking Allegro in a transaction.
    photos: {},
    requiredParameters: null,
  });
}

async function requireJoinable(
  actor: Actor,
  targets: ProductDraftWithId[],
): Promise<void> {
  for (const target of targets) {
    await requireNotPublished(target, "INVALID");
    if (target.publication)
      throw new AppError(
        "INVALID",
        `${target.brand} ${target.manufacturerCode} był już wysyłany do wystawienia, więc nie można dołączyć do niego koloru. Dokończ wystawienie i dołącz kolor do wystawionego modelu.`,
      );
  }
  await requireNobodyElse(actor, targets);
}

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
 * Makes drafts of the chosen cards; the other ones stay in the import, and an import without cards is deleted. One
 * transaction per call: it reads the import, looks in `productDrafts` for the `modelKey` of each card and checks
 * `findImportProblems` again, so two people cannot make two drafts of one model without knowing (K6). Then it refuses
 * with INVALID, and the window asks for `findExistingModels` again.
 *
 * - no decision or "separate": a new draft, with `initialDescription` and the producer of the last model of the brand;
 * - join a draft: `joinColors`;
 * - join a product: a draft with `addsColorTo` and the data of the model (spec §3). The brand and the code keep the
 *   spelling of the model.
 *
 * Photos get `draftId` and keep `importId`. Every draft made or changed here gets `lastSaveId` = `saveId`, so a repeated
 * call, also when the import is gone already, finds them by it and gives the same answer.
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
      const keys = cards.map(keyOf).filter(Boolean);
      const models = await readOpenModels(keys, transaction);
      await requireNoProblems(cards, saved, models);

      const joined = new Set(
        cards.flatMap(({ decision }) =>
          decision?.kind === "join" && decision.target === "draft"
            ? [decision.id]
            : [],
        ),
      );
      const targets = models.drafts.filter(({ id }) => joined.has(id));
      await requireJoinable(actor, targets);

      const changed = new Map(targets.map((draft) => [draft.id, draft]));
      const created: ProductDraftWithId[] = [];
      const draftIds = new Set<string>();
      const moved: Array<{ photoId: string; draftId: string }> = [];
      for (const card of cards) {
        const { decision } = card;
        const target =
          decision?.kind === "join" ? changed.get(decision.id) : undefined;
        let draft: ProductDraftWithId;
        if (target) {
          draft = await withColorsOf(actor, target, card);
          changed.set(draft.id, draft);
        } else {
          const content =
            decision?.kind === "join"
              ? await newColorsOf(
                  actor,
                  await requireProduct(actor, decision.id),
                  card,
                )
              : newModel(card, models.products);
          draft = { ...content, ...written(actor, { revision: 0 }, saveId) };
          created.push(draft);
        }
        draftIds.add(draft.id);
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
      for (const draft of changed.values())
        setDraft(transaction, {
          ...draft,
          ...written(actor, draft, saveId),
        });
      const updatedAt = new Date().toISOString();
      for (const { photoId, draftId } of moved)
        transaction.update(draftPhotos().doc(photoId), { draftId, updatedAt });
      const answer = { draftIds: [...draftIds], leftPhotoIds };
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

/**
 * Models with the same `modelKey` in `productDrafts`, `products` and `legacyProducts`. Reads only the brand, the code,
 * the colors and one photo of each. Gives the product and all drafts that add colors to it, also the ones that wait.
 * Drafts whose publication made an offer are left out: their product is there.
 */
export async function findExistingModels(
  actor: Actor,
  { brand, manufacturerCode }: { brand: string; manufacturerCode: string },
): Promise<ExistingModel[]> {
  authorize(actor, "panel.access");
  const key = modelKey(brand, manufacturerCode);
  if (!key) return [];
  const [models, legacy] = await Promise.all([
    readOpenModels([key]),
    readLegacyModels(key),
  ]);
  const firstPhotoOf = (draftId: string) =>
    models.drafts
      .find(({ id }) => id === draftId)
      ?.colors.flatMap(({ photoIds }) => photoIds)[0];
  const open = models.existing(key);
  const photos = await readPhotos(
    open.flatMap(({ kind, id }) =>
      kind === "draft" ? (firstPhotoOf(id) ?? []) : [],
    ),
  );
  const imageOf = async ({ kind, id }: ExistingModel) => {
    if (kind === "product") {
      const product = models.products.find((other) => other.id === id);
      return product ? imageOfProduct(product) : null;
    }
    const photo = photos.get(firstPhotoOf(id) ?? "");
    return photo ? (await withUrls(photo)).thumbUrl : null;
  };
  return [
    ...(await Promise.all(
      open.map(async (model) => ({ ...model, imageUrl: await imageOf(model) })),
    )),
    ...legacy,
  ];
}
