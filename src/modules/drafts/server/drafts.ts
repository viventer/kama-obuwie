import "server-only";

import { getSizingTable } from "@/modules/catalog/server/queries";
import { DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME } from "@/modules/offers/constants";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type {
  ChangeIdentity,
  PostponeColor,
  SaveBasis,
  SaveDraftStage,
  SetStageDone,
} from "../action-schemas";
import { isSameColor, variantName } from "../colors";
import { findIdentityProblems, identityScope } from "../importRules";
import { draftName, isModelName, modelKey } from "../modelKey";
import type {
  DraftStage,
  ProductDraft,
  ProductDraftWithId,
  StageChange,
  StageData,
} from "../schemas";
import {
  findStageProblems,
  inheritsModel,
  isInheritedStage,
  type StageContext,
  stageContextOf,
  stagesStillDone,
} from "../stages";
import { changeStage, hasSameColors, markStage } from "../transitions";
import type { SavedDraft } from "../types";
import { settleCutout } from "./cutout";
import { discardDocuments, forgetFailedPublication } from "./documents";
import { lastProducerOf, readOpenModels } from "./existingModels";
import { readLocks, requireLock } from "./lock";
import { requireNotPublished } from "./publicationRefusal";
import { getCategoryParameters } from "./queries";
import { deleteFilesOfPhotos } from "./storage";
import {
  draftOf,
  draftPhotos,
  drafts,
  photoOf,
  readDraft,
  readPhotos,
} from "./store";
import { isRepeated, savedOf, setDraft, written } from "./writes";

/*
 * Every write here: `requireLock` with the window, then a transaction that asks `saveVerdict`, changes the draft with a
 * function of `transitions.ts`, raises `revision` and sets `lastSaveId`, `updatedAt` and `updatedBy`. A write to
 * another draft (a color that joins it, the end of waiting) removes its `lastSaveId` or sets the one of this operation:
 * otherwise a window with that draft would take the change for its own.
 *
 * Refusals the card treats as final for this window have the code CONFLICT: somebody else edits the model, a "stale"
 * save ("Ten model zmieniono w innym oknie. Odśwież"), every `publicationState` (`PUBLICATION_REFUSALS`). All others
 * have INVALID or NOT_FOUND, because after CONFLICT the card stops saving.
 */

export const draftIsGone = () =>
  new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");

/**
 * One save of a draft. `change` runs in the transaction, after the checks every save needs, and gives the draft without
 * the fields of the write. It may run more than once. A repeated save answers with the draft as it is.
 */
async function changeDraft(
  actor: Actor,
  input: SaveBasis & { draftId: string },
  change: (
    draft: ProductDraftWithId,
    transaction: FirebaseFirestore.Transaction,
  ) => Promise<ProductDraftWithId>,
): Promise<SavedDraft> {
  const ref = drafts().doc(input.draftId);
  return adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists) throw draftIsGone();
    const draft = draftOf(doc);
    if (isRepeated(draft, input, "model")) return savedOf(draft);
    await requireNotPublished(draft);
    const next = {
      ...(await change(draft, transaction)),
      ...written(actor, draft, input.saveId),
    };
    setDraft(transaction, next);
    return savedOf(next);
  });
}

/**
 * What the rules of the stages need. Allegro is asked for the parameters, and the shop and the drafts for the models
 * with the key of the draft, only when they can change the answer, because autosave runs all the time. Without the
 * parameters an earlier "Gotowe" in Parametry stays, without the models one in Dane podstawowe.
 */
export async function readContext(
  actor: Actor,
  draft: ProductDraftWithId,
  {
    withParameters,
    withModels = false,
  }: { withParameters: boolean; withModels?: boolean },
): Promise<StageContext> {
  const { sizingTableId } = draft.basics;
  const key = draft.modelKey;
  const [photos, table, parameters, existingModels] = await Promise.all([
    readPhotos(draft.colors.flatMap(({ photoIds }) => photoIds)),
    sizingTableId ? getSizingTable(actor, sizingTableId) : null,
    withParameters && draft.categoryId
      ? getCategoryParameters(actor, { categoryId: draft.categoryId })
      : null,
    withModels && key
      ? readOpenModels([key]).then((models) => models.existing(key))
      : withModels
        ? []
        : undefined,
  ]);
  return stageContextOf(draft, {
    photos: [...photos.values()],
    sizingTables: table ? [table] : [],
    parameters,
    existingModels,
  });
}

/**
 * The context of the draft after `change`. Read before the transaction, because Allegro can be slow, and again in it
 * when the draft was saved meanwhile.
 */
async function prepareContext(
  actor: Actor,
  draftId: string,
  options: Parameters<typeof readContext>[2],
  change: (draft: ProductDraftWithId) => ProductDraftWithId = (draft) => draft,
): Promise<(draft: ProductDraftWithId) => Promise<StageContext>> {
  const read = (draft: ProductDraftWithId) =>
    readContext(actor, change(draft), options);
  const draft = await readDraft(draftId);
  if (!draft) throw draftIsGone();
  const context = await read(draft);
  return async (current) =>
    current.revision === draft.revision ? context : read(current);
}

export const NO_CONTEXT: StageContext = {
  photos: {},
  sizingTable: null,
  requiredParameters: null,
};

/** After the first "Wystaw" the product and the offers have the colors already (spec §2, step 12). */
const colorsAreFixed = () =>
  new AppError(
    "INVALID",
    "Ten model był już wysyłany do wystawienia, więc jego marki, kodu i kolorów nie można zmienić.",
  );

/** Brand or code of the change differ from those of the draft. The stage schema trims them. */
const isRenamed = (
  draft: Pick<ProductDraft, "brand" | "manufacturerCode">,
  { brand, manufacturerCode }: StageData<"basics">,
): boolean =>
  brand.trim() !== draft.brand.trim() ||
  manufacturerCode.trim() !== draft.manufacturerCode.trim();

/**
 * A draft with a new color of a model takes these from the model (K27). Brand and code change only while
 * `identityScope` is "all": the product and the SKU get them at the first "Wystaw".
 */
export function requireOwnData(draft: ProductDraft, change: StageChange): void {
  if (change.stage === "basics" && isRenamed(draft, change.data)) {
    const scope = identityScope(draft);
    if (scope === "none") throw colorsAreFixed();
    if (scope === "colors")
      throw new AppError(
        "INVALID",
        "Marka i kod są przejęte z modelu i nie można ich tu zmienić.",
      );
  }
  if (
    isInheritedStage(draft, change.stage) ||
    (inheritsModel(draft) &&
      change.stage === "basics" &&
      change.data.basics.sizingTableId !== draft.basics.sizingTableId)
  )
    throw new AppError(
      "INVALID",
      "Tabela rozmiarów, parametry i opis są przejęte z modelu i nie można ich tu zmienić.",
    );
}

/** Photos that were not in the draft have to belong to it, and each one is in one place. */
export async function requireOwnPhotos(
  draft: ProductDraftWithId,
  change: StageChange,
): Promise<void> {
  if (change.stage !== "photos") return;
  const ids = change.data.colors.flatMap(({ photoIds }) => photoIds);
  const known = new Set(draft.colors.flatMap(({ photoIds }) => photoIds));
  const added = ids.filter((id) => !known.has(id));
  const photos = await readPhotos(added);
  if (
    new Set(ids).size !== ids.length ||
    added.some((id) => photos.get(id)?.draftId !== draft.id)
  )
    throw new AppError(
      "INVALID",
      "Zdjęcie nie należy do tego modelu albo jest w nim dwa razy.",
    );
}

/**
 * The producer that a save of Dane podstawowe gives an empty, own `responsibleProducer`: the one of the newest model of
 * a newly typed brand, or the default one with "Bez marki". A filled one is never changed. The products are read only
 * when the brand changes, because autosave runs all the time.
 */
async function prepareProducer(
  draftId: string,
  change: StageChange,
): Promise<(draft: ProductDraftWithId) => string | undefined> {
  if (change.stage !== "basics") return () => undefined;
  const { brand, noBrand } = change.data;
  const saved = brand ? await readDraft(draftId) : null;
  const products =
    saved && brand !== saved.brand.trim()
      ? (await readOpenModels([])).products
      : [];
  return (draft) => {
    if (draft.responsibleProducer || isInheritedStage(draft, "parameters"))
      return undefined;
    if (brand && brand !== draft.brand.trim())
      return lastProducerOf(brand, products);
    return !brand && noBrand
      ? DEFAULT_ALLEGRO_RESPONSIBLE_PRODUCER_NAME
      : undefined;
  };
}

/**
 * Autosave of one stage with `changeStage`. Refuses when the colors differ from those of the draft. The sizing table and
 * the parameters for the context are the ones of the change, not of the saved draft.
 *
 * Dane podstawowe hold the brand and the code (`requireOwnData` says when they can change) and may fill the producer
 * (`prepareProducer`). Drafts that wait for this one get the new brand, code and `modelKey` in the same transaction. A new
 * brand or code takes back no "Gotowe", here or in them.
 */
export async function saveDraftStage(
  actor: Actor,
  input: SaveDraftStage,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  const { draftId, change } = input;
  await requireLock(actor, draftId, input.windowId);
  await prepareSave(actor, input);
  const contextOf = await prepareContext(
    actor,
    draftId,
    { withParameters: change.stage === "parameters" },
    (draft) => changeStage(draft, change, () => NO_CONTEXT),
  );
  const producerOf = await prepareProducer(draftId, change);
  /** Photos that this save takes out of the draft. */
  let removed: string[] = [];
  const saved = await changeDraft(actor, input, async (draft, transaction) => {
    requireOwnData(draft, change);
    if (!hasSameColors(draft, change))
      throw new AppError(
        "INVALID",
        "Kolory modelu się zmieniły. Odśwież stronę.",
      );
    await requireOwnPhotos(draft, change);
    if (change.stage === "basics" && isRenamed(draft, change.data))
      await renameWaiting(actor, draft, change.data, transaction);
    const context = await contextOf(draft);
    const responsibleProducer = producerOf(draft);
    const next = changeStage(
      responsibleProducer ? { ...draft, responsibleProducer } : draft,
      change,
      () => context,
    );
    const kept = new Set(next.colors.flatMap(({ photoIds }) => photoIds));
    removed = draft.colors
      .flatMap(({ photoIds }) => photoIds)
      .filter((id) => !kept.has(id));
    return next;
  });
  await settleCutout(actor, removed);
  return saved;
}

/** Colors put aside from the draft keep the brand and the code of their model. */
async function renameWaiting(
  actor: Actor,
  draft: ProductDraftWithId,
  { brand, manufacturerCode }: StageData<"basics">,
  transaction: FirebaseFirestore.Transaction,
): Promise<void> {
  const { docs } = await transaction.get(
    drafts().where("waitsForDraft", "==", draft.id),
  );
  const waiting = docs.map(draftOf);
  if (waiting.length === 0) return;
  await requireNobodyElse(actor, waiting);
  const identity = {
    brand,
    manufacturerCode,
    modelKey: modelKey(brand, manufacturerCode) ?? "",
  };
  for (const other of waiting)
    setDraft(transaction, {
      ...other,
      ...identity,
      ...written(actor, other, null),
    });
}

async function prepareSave(
  actor: Actor,
  input: SaveBasis & { draftId: string },
): Promise<void> {
  const draft = await readDraft(input.draftId);
  if (!draft?.publication || isRepeated(draft, input, "model")) return;
  const { publication } = draft;
  await requireNotPublished(draft);
  await forgetFailedPublication(actor, { ...draft, publication });
}

/** "Gotowe" and "Cofnij" with `markStage`. "Gotowe" is refused (INVALID) while `findStageProblems` finds anything. */
export async function setStageDone(
  actor: Actor,
  input: SetStageDone,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  const { draftId, stage, done } = input;
  await requireLock(actor, draftId, input.windowId);
  // Only "Gotowe" in Dane podstawowe looks for other models with this brand and code.
  const contextOf = await prepareContext(actor, draftId, {
    withParameters: stage === "parameters",
    withModels: done && stage === "basics",
  });
  return changeDraft(actor, input, async (draft) => {
    if (isInheritedStage(draft, stage))
      throw new AppError("INVALID", "Ten etap jest przejęty z modelu.");
    const problems = done
      ? findStageProblems(draft, stage, await contextOf(draft))
      : [];
    if (problems.length > 0)
      throw new AppError(
        "INVALID",
        `Brakuje: ${problems.map(({ message }) => message).join("; ")}.`,
      );
    return markStage(draft, stage, done);
  });
}

function onlyColors(
  draft: ProductDraftWithId,
  isKept: (colorId: string) => boolean,
): ProductDraftWithId {
  const colorsToCheck: ProductDraft["colorsToCheck"] = {};
  for (const stage of Object.keys(draft.colorsToCheck) as DraftStage[]) {
    const ids = draft.colorsToCheck[stage]?.filter(isKept) ?? [];
    if (ids.length > 0) colorsToCheck[stage] = ids;
  }
  return {
    ...draft,
    colors: draft.colors.filter(({ id }) => isKept(id)),
    colorsToCheck,
  };
}

/**
 * Puts a color aside into a draft of its own, with `waitsForDraft` (spec §3). Its photos get the new `draftId`. The new
 * draft inherits the sizing table, parameters and description, so `publishDraft` of the model refreshes them when it
 * changes `waitsForDraft` to `addsColorTo`. Refuses the last color. A color put aside from a draft that itself adds to a
 * model gets the same `addsColorTo` or `waitsForDraft`, so waiting is never a chain. The id of the new draft is `saveId`:
 * a repeated call answers the same.
 */
export async function postponeColor(
  actor: Actor,
  input: PostponeColor,
): Promise<SavedDraft & { newDraftId: string }> {
  authorize(actor, "panel.access");
  const { draftId, colorId, saveId } = input;
  await requireLock(actor, draftId, input.windowId);
  const saved = await changeDraft(actor, input, async (draft, transaction) => {
    const color = draft.colors.find(({ id }) => id === colorId);
    if (!color)
      throw new AppError("INVALID", "Tego koloru nie ma już w modelu.");
    if (draft.colors.length === 1)
      throw new AppError("INVALID", "Nie można odłożyć jedynego koloru.");
    // The color waits for a model that has a name.
    if (!isModelName(draft.manufacturerCode))
      throw new AppError(
        "INVALID",
        "Najpierw wpisz kod producenta w Danych podstawowych.",
      );
    if (draft.publication) throw colorsAreFixed();

    const { addsColorTo, waitsForDraft } = draft;
    const postponed: ProductDraftWithId = {
      ...onlyColors(draft, (id) => id === colorId),
      id: saveId,
      ...(addsColorTo
        ? { addsColorTo }
        : { waitsForDraft: waitsForDraft ?? draft.id }),
      ...written(actor, { revision: 0 }, null),
    };
    const photos = await readPhotos(color.photoIds);
    const context = await readContext(actor, postponed, {
      withParameters: false,
    });
    setDraft(transaction, {
      ...postponed,
      // Inherited stages are always done. The photos get one more rule: the description is locked now.
      doneStages: stagesStillDone(
        {
          ...postponed,
          doneStages: [
            ...new Set<DraftStage>([
              ...postponed.doneStages,
              "parameters",
              "description",
            ]),
          ],
        },
        context,
      ),
    });
    for (const id of photos.keys())
      transaction.update(draftPhotos().doc(id), {
        draftId: saveId,
        updatedAt: new Date().toISOString(),
      });
    return onlyColors(draft, (id) => id !== colorId);
  });
  return { ...saved, newDraftId: saveId };
}

/**
 * For drafts that an operation on another document changes as well. INVALID, because the window that asked can still
 * save its own document. Their locks are not taken: nobody opens them here.
 */
export async function requireNobodyElse(
  actor: Actor,
  others: ProductDraftWithId[],
): Promise<void> {
  const locks = await readLocks(
    actor,
    others.map(({ id }) => id),
  );
  for (const [index, lock] of locks.entries()) {
    if (lock?.kind !== "other") continue;
    const other = others[index];
    throw new AppError(
      "INVALID",
      `${lock.person.name} edytuje wersję roboczą ${draftName(other)} (${other.colors.map(variantName).join(", ")}). Spróbuj, gdy skończy.`,
    );
  }
}

/**
 * "Zmień" next to the name of the model: only the colors, until the first "Wystaw" (brand and code are in Dane
 * podstawowe). Refuses with INVALID when `identityScope` does not allow it, `findIdentityProblems` finds anything or the
 * ids of the colors differ from those of the draft. Reads the models with the key of the draft in the transaction, as
 * `approveImport` does (K6), and always the drafts that wait for this one.
 *
 * A title has the color in it, so when a color changes the stage Tytuł loses "Gotowe".
 */
export async function changeIdentity(
  actor: Actor,
  input: ChangeIdentity,
): Promise<SavedDraft> {
  authorize(actor, "panel.access");
  const { draftId } = input;
  await requireLock(actor, draftId, input.windowId);
  return changeDraft(actor, input, async (draft, transaction) => {
    if (identityScope(draft) === "none") throw colorsAreFixed();
    const changed = new Map(input.colors.map((color) => [color.id, color]));
    if (
      changed.size !== input.colors.length ||
      changed.size !== draft.colors.length ||
      !draft.colors.every(({ id }) => changed.has(id))
    )
      throw new AppError(
        "INVALID",
        "Kolory modelu się zmieniły. Odśwież stronę.",
      );

    const key = draft.modelKey;
    const [models, waiting] = await Promise.all([
      readOpenModels(key ? [key] : [], transaction),
      transaction.get(drafts().where("waitsForDraft", "==", draft.id)),
    ]);
    const existing = key ? models.existing(key) : [];
    const known = new Set(existing.map(({ id }) => id));
    // Without a code the drafts that wait have no key either, so no query by the key finds them.
    for (const other of waiting.docs.map(draftOf))
      if (!known.has(other.id))
        existing.push({
          kind: "draft",
          id: other.id,
          modelId: draft.id,
          brand: other.brand,
          manufacturerCode: other.manufacturerCode,
          colors: other.colors,
          imageUrl: null,
        });
    const problems = findIdentityProblems(draft, input, existing);
    if (problems.length > 0)
      throw new AppError(
        "INVALID",
        `Popraw: ${problems.map(({ message }) => message).join("; ")}.`,
      );

    const colors = draft.colors.map((color) => {
      const { shade, additionalColor, ...rest } = changed.get(
        color.id,
      ) as ChangeIdentity["colors"][number];
      return { ...color, ...rest, shade, additionalColor };
    });
    const isRecolored = colors.some(
      (color, index) => !isSameColor(color, draft.colors[index]),
    );
    return {
      ...draft,
      colors,
      doneStages: isRecolored
        ? draft.doneStages.filter((stage) => stage !== "titles")
        : draft.doneStages,
    };
  });
}

const requireNobodyWaits = ({
  docs,
}: FirebaseFirestore.QuerySnapshot): void => {
  if (docs.length === 0) return;
  throw new AppError(
    "INVALID",
    `Na ten model czeka odłożony kolor: ${docs
      .flatMap((other) => draftOf(other).colors.map(variantName))
      .join(", ")}. Najpierw go usuń.`,
  );
};

/**
 * Deletes the draft, its photos and their files. Refuses when a color put aside waits for it and with any
 * `publicationState`. After a "Wystaw" that made no offer its product and offers go first (`discardDocuments`): while
 * the draft is there, an interrupted call can be repeated. Files go after the documents, so an interrupted call leaves
 * only files.
 */
export async function deleteDraft(
  actor: Actor,
  { draftId }: { draftId: string },
): Promise<void> {
  authorize(actor, "panel.access");
  await requireLock(actor, draftId);
  const waitingFor = drafts().where("waitsForDraft", "==", draftId);
  const draft = await readDraft(draftId);
  if (draft?.publication) {
    await requireNotPublished(draft);
    requireNobodyWaits(await waitingFor.get());
    await discardDocuments(actor, draft);
  }
  const deleted = await adminDB.runTransaction(async (transaction) => {
    const ref = drafts().doc(draftId);
    const [doc, waiting, photos] = await Promise.all([
      transaction.get(ref),
      transaction.get(waitingFor),
      transaction.get(draftPhotos().where("draftId", "==", draftId)),
    ]);
    if (!doc.exists) return [];
    await requireNotPublished(draftOf(doc));
    requireNobodyWaits(waiting);
    for (const photo of photos.docs) transaction.delete(photo.ref);
    transaction.delete(ref);
    return photos.docs.map(photoOf);
  });
  await settleCutout(actor, deleted);
  await deleteFilesOfPhotos(deleted.map(({ id }) => id));
}
