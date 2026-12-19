import "server-only";

import type { ProductWithId } from "@/modules/catalog/schemas";
import {
  getProduct,
  getSizingTable,
  requireProduct,
} from "@/modules/catalog/server/queries";
import { generateUniqueSKU } from "@/modules/catalog/server/service";
import type { SavedWithWarnings } from "@/modules/offers/action-schemas";
import { startModelPublication } from "@/modules/offers/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getAction } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { PublishDraft } from "../action-schemas";
import { variantName } from "../colors";
import { PUBLICATION_REFUSALS, publicationState } from "../publicationState";
import type { DraftPublication, ProductDraftWithId } from "../schemas";
import {
  draftPrices,
  findPublishBlockers,
  type StageContext,
  type StageProblem,
  stageContextOf,
  stagesStillDone,
} from "../stages";
import type { SavedDraft } from "../types";
import { copiesOf, copyFiles, writeDocuments } from "./documents";
import { draftIsGone, readContext } from "./drafts";
import { withInherited } from "./inherited";
import { requireLock } from "./lock";
import { readPublication } from "./publicationView";
import { deleteFilesOfPhotos, fileExists } from "./storage";
import {
  draftOf,
  draftPhotos,
  drafts,
  photoOf,
  readDraft,
  readPhotos,
} from "./store";
import { isRepeated, savedOf, setDraft, written } from "./writes";

/**
 * "Wystaw" and "Wznów publikację". Refuses with INVALID while `findPublishBlockers` finds anything, then step by step:
 * ids and SKU into `publication` → copies of the photos, `products` and `offers` (`writeDocuments`) →
 * `startModelPublication`. Every step can be repeated, so another click continues where the first one stopped (K35),
 * also when `saveVerdict` says "repeated". Once an offer exists only the last step runs: it makes what is missing from
 * the documents, and the draft is not copied over what is on sale. An unaccepted AI proposal is never read here: it is
 * not in the draft (K20).
 */
export async function publishDraft(
  actor: Actor,
  input: PublishDraft,
): Promise<SavedDraft & SavedWithWarnings> {
  authorize(actor, "panel.access");
  const { draftId, actionId } = input;
  await requireLock(actor, draftId, input.windowId);
  const saved = await readDraft(draftId);
  if (!saved) {
    // This very click made everything and closed the draft, and only its answer got lost.
    if (!(await getAction(actionId))) throw draftIsGone();
    return {
      revision: input.revision + 1,
      doneStages: [],
      colorsToCheck: {},
      warnings: [],
    };
  }
  const started =
    saved.publication?.actionId === actionId ? await getAction(actionId) : null;
  if (started) {
    // The answer to this very click got lost.
    if (saved.lastSaveId === input.saveId)
      return { ...savedOf(saved), warnings: [] };
    // The same action never starts twice, so this click would do nothing.
    throw new AppError(
      "CONFLICT",
      started.state === "running"
        ? PUBLICATION_REFUSALS.publishing
        : "Ta publikacja już się zakończyła. Odśwież kartę i sprawdź jej wynik.",
    );
  }

  const isPublished = (await requirePublishable(saved)) === "published";
  const ready = isPublished ? saved : await requireComplete(actor, saved);
  const draft = await giveIds(actor, input, saved, ready);
  const { publication } = draft;

  try {
    if (!isPublished) await writeDocuments(actor, draft);
    const { warnings } = await startModelPublication(actor, {
      actionId: publication.actionId,
      productId: publication.productId,
      draftId,
      ...(draft.addsColorTo ? { colors: draft.colors.map(variantName) } : {}),
      // The card goes on to the next model, so the message at the end leads back here. After a full success the
      // draft is gone and the same address shows "Model wystawiony" from the action.
      resultHref: `/admin-panel/drafts/${draftId}?stage=publish&action=${publication.actionId}`,
    });
    // No new action, because nothing is missing. An earlier one may have ended before it closed the draft.
    if (!(await getAction(publication.actionId))) await closeDraft({ draftId });
    return { ...savedOf(draft), warnings };
  } catch (error) {
    // The draft has a new revision now, which a window that gets a plain refusal would not know.
    if (error instanceof AppError)
      throw new AppError("CONFLICT", error.message);
    throw error;
  }
}

/** Only a draft without an offer and one with some offers missing. */
async function requirePublishable(
  draft: ProductDraftWithId,
): Promise<"published" | null> {
  const state = publicationState(await readPublication(draft));
  if (state === "publishing" || state === "uncertain")
    throw new AppError("CONFLICT", PUBLICATION_REFUSALS[state]);
  return state;
}

/** The complete draft. One with new colors of a model gets what the model has now, not at the time of the import. */
async function requireComplete(
  actor: Actor,
  saved: ProductDraftWithId,
): Promise<ProductDraftWithId> {
  const product = saved.addsColorTo
    ? await requireProduct(actor, saved.addsColorTo)
    : null;
  const draft = product ? withInherited(saved, product) : saved;
  if (product) requireNewColors(draft, product);
  const context = await readContext(actor, draft, {
    withParameters: true,
    withModels: true,
  });
  const problems = findPublishBlockers(draft, context);
  if (problems.length === 0) return draft;
  const known = product
    ? findPublishBlockers(
        saved,
        await readContext(actor, saved, { withParameters: false }),
      ).map(({ message }) => message)
    : [];
  if (product && problems.some(({ message }) => !known.includes(message))) {
    await saveInherited(actor, draft, context);
    throw new AppError(
      "CONFLICT",
      `Model zmienił się od dodania tego koloru. Odśwież kartę i uzupełnij: ${listOf(problems)}.`,
    );
  }
  throw new AppError("INVALID", `Brakuje: ${listOf(problems)}.`);
}

const listOf = (problems: StageProblem[]): string =>
  problems.map(({ message }) => message).join("; ");

/** A color of the product without a place in `publication` is not ours, e.g. another draft has published it. */
function requireNewColors(
  { colors, publication }: ProductDraftWithId,
  product: ProductWithId,
): void {
  const taken = (product.colorVariants ?? []).map(variantName);
  const repeated = colors
    .filter((color) => !publication?.offers[color.id])
    .map(variantName)
    .filter((name) => taken.includes(name));
  if (repeated.length > 0)
    throw new AppError(
      "INVALID",
      `Ten model ma już kolor ${repeated.join(", ")}.`,
    );
}

async function saveInherited(
  actor: Actor,
  draft: ProductDraftWithId,
  context: StageContext,
): Promise<void> {
  await adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(drafts().doc(draft.id));
    if (!doc.exists || draftOf(doc).revision !== draft.revision) return;
    setDraft(transaction, {
      ...draft,
      doneStages: stagesStillDone(draft, context),
      ...written(actor, draft, null),
    });
  });
}

/**
 * Saves the ids and the SKUs of the documents before anything is made. Those given once stay, also after a failed
 * publication, because `external.id` on Allegro is made of them.
 */
async function giveIds(
  actor: Actor,
  input: PublishDraft,
  saved: ProductDraftWithId,
  ready: ProductDraftWithId,
): Promise<ProductDraftWithId & { publication: DraftPublication }> {
  const { actionId } = input;
  const offers: DraftPublication["offers"] = { ...saved.publication?.offers };
  for (const { id } of saved.colors)
    offers[id] ??= {
      offerId: adminDB.collection("offers").doc().id,
      SKU: await generateUniqueSKU(),
    };
  const productId =
    saved.publication?.productId ??
    saved.addsColorTo ??
    adminDB.collection("products").doc().id;

  return adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(drafts().doc(saved.id));
    if (!doc.exists) throw draftIsGone();
    const draft = draftOf(doc);
    if (isRepeated(draft, input, "model") && draft.publication)
      return { ...draft, publication: draft.publication };
    // Saved between the check and this transaction.
    if (draft.revision !== saved.revision)
      throw new AppError(
        "CONFLICT",
        "Ten model zmieniono w innym oknie. Odśwież.",
      );
    // The shop and Allegro prices stop following the purchase price, so a correction of it after "Wystaw" does not
    // change live offers.
    const { AL1, DTC } = draftPrices(ready);
    const next = {
      ...ready,
      offerSettings: {
        ...ready.offerSettings,
        prices: { ...ready.offerSettings.prices, AL1, DTC },
      },
      publication: { productId, actionId, offers },
      ...written(actor, draft, input.saveId),
    };
    setDraft(transaction, next);
    return next;
  });
}

const SYSTEM: Actor = { kind: "system", name: "qstash" };

/**
 * `onFinished` of the publication: every offer exists, so the draft, its photos and their files go, after a check that
 * the copies exist. A copy that is missing is made again, and when that fails the draft stays. A color that waits for
 * this draft gets `addsColorTo` and what the model has now. Safe to repeat, also without the draft. Called by the
 * registry of operations, because offers cannot import drafts. No `actor`: never from an action.
 */
export async function closeDraft({
  draftId,
}: {
  draftId: string;
}): Promise<void> {
  const draft = await readDraft(draftId);
  if (!draft?.publication) return;
  const { productId } = draft.publication;
  const [product, view] = await Promise.all([
    getProduct(SYSTEM, productId),
    readPublication(draft),
  ]);
  const isInShop = draft.colors.every(
    (color) => product?.offersIds?.[variantName(color)],
  );
  // E.g. the stock of a size grew after the last offer. "Wznów publikację" makes it.
  if (!product || !isInShop || view?.missingOffers.length) return;
  await restoreCopies(draft, product);

  const photoIds = await adminDB.runTransaction(async (transaction) => {
    const ref = drafts().doc(draftId);
    const [doc, waiting, photos] = await Promise.all([
      transaction.get(ref),
      transaction.get(drafts().where("waitsForDraft", "==", draftId)),
      transaction.get(draftPhotos().where("draftId", "==", draftId)),
    ]);
    if (!doc.exists) return [];
    const released = await Promise.all(
      waiting.docs.map((other) => releaseColor(draftOf(other), product)),
    );
    for (const other of released) setDraft(transaction, other);
    for (const photo of photos.docs) transaction.delete(photo.ref);
    transaction.delete(ref);
    return photos.docs.map((photo) => photoOf(photo).id);
  });
  await deleteFilesOfPhotos(photoIds);
}

/** Only the copies that the product still has: its photos may have been changed in the panel since. */
async function restoreCopies(
  draft: ProductDraftWithId,
  product: ProductWithId,
): Promise<void> {
  const photos = await readPhotos(
    draft.colors.flatMap(({ photoIds }) => photoIds),
  );
  const { files } = copiesOf(product.id, draft.colors, photos);
  const listed = new Set(
    [...(product.rawPhotos ?? []), ...(product.editedPhotos ?? [])].map(
      ({ filePath }) => filePath,
    ),
  );
  const expected = files.filter(({ to }) => listed.has(to));
  const exist = await Promise.all(expected.map(({ to }) => fileExists(to)));
  await copyFiles(expected.filter((_, index) => !exist[index]));
}

async function releaseColor(
  waiting: ProductDraftWithId,
  product: ProductWithId,
): Promise<ProductDraftWithId> {
  const { waitsForDraft: _, lastSaveId: __, ...rest } = waiting;
  const draft: ProductDraftWithId = {
    ...withInherited(rest, product),
    addsColorTo: product.id,
    revision: waiting.revision + 1,
    updatedAt: new Date().toISOString(),
  };
  const { sizingTableId } = draft.basics;
  const [photos, table] = await Promise.all([
    readPhotos(draft.colors.flatMap(({ photoIds }) => photoIds)),
    sizingTableId ? getSizingTable(SYSTEM, sizingTableId) : null,
  ]);
  const context = stageContextOf(draft, {
    photos: [...photos.values()],
    sizingTables: table ? [table] : [],
    parameters: null,
  });
  return { ...draft, doneStages: stagesStillDone(draft, context) };
}
