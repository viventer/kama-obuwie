import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import type { ProductWithId } from "@/modules/catalog/schemas";
import {
  getCategory,
  getProduct,
  requireProduct,
} from "@/modules/catalog/server/queries";
import { updateProduct } from "@/modules/catalog/server/service";
import type { OfferWithId } from "@/modules/offers/schemas";
import { getOffer } from "@/modules/offers/server/queries";
import {
  addToMerchantCenter,
  editOffer,
  saveProductDescription,
  saveProductParameters,
  saveProductPhotos,
  setAvailability,
} from "@/modules/offers/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { Lock, SaveFix } from "../action-schemas";
import { variantName } from "../colors";
import { PUBLICATION_REFUSALS, publicationState } from "../publicationState";
import type {
  CardStage,
  DraftColor,
  DraftPublication,
  ProductDraftWithId,
} from "../schemas";
import { CARD_STAGES } from "../schemas";
import {
  draftPrices,
  type FixScope,
  findStageProblems,
  isFieldDisabled,
  merchantTitleOf,
  type PriceChannel,
  type StageField,
  stockOf,
} from "../stages";
import { changeStage, hasSameColors } from "../transitions";
import type { SavedDraft } from "../types";
import {
  copiesOf,
  copyFiles,
  editedPathOf,
  pricesOf,
  writeDocuments,
} from "./documents";
import {
  draftIsGone,
  NO_CONTEXT,
  readContext,
  requireOwnData,
  requireOwnPhotos,
} from "./drafts";
import { requireLock } from "./lock";
import { readPublication } from "./publicationView";
import {
  draftOf,
  draftPhotos,
  drafts,
  photoOf,
  readDraft,
  readPhotos,
} from "./store";
import { isRepeated, savedOf, setDraft, written } from "./writes";

type PublishedDraft = ProductDraftWithId & { publication: DraftPublication };

/**
 * "Zapisz poprawkę" after a failed publication (K34). The documents change first and the draft last: a call cut off in
 * the middle is done again as a whole, and "Ponów" never publishes older data than the card shows.
 *
 * Before the first offer anything may differ, and the product and the offers are made from the draft again. After it,
 * also when it is uncertain whether an offer exists, only `field` may differ ("all": every field of a stage), and the
 * change goes through the services that edit a published model. There is no second way to change live offers. Only what
 * the person changed is sent: the stock and the prices may have changed since the publication.
 */
export async function saveFix(
  actor: Actor,
  input: SaveFix,
): Promise<SavedDraft & { warnings: string[] }> {
  authorize(actor, "panel.access");
  const { draftId, changes } = input;
  await requireLock(actor, draftId, input.windowId);
  const saved = await readDraft(draftId);
  if (!saved) throw draftIsGone();
  if (isRepeated(saved, input, "model"))
    return { ...savedOf(saved), warnings: [] };
  const { publication } = saved;
  if (!publication)
    throw new AppError("INVALID", "Ten model nie był jeszcze wystawiany.");
  const before: PublishedDraft = { ...saved, publication };
  const view = await readPublication(before);
  const state = publicationState(view);
  if (state === "publishing")
    throw new AppError("CONFLICT", PUBLICATION_REFUSALS.publishing);

  const next = await applyChanges(actor, before, changes);
  let warnings: string[] = [];
  if (state === null) {
    if ((await writeDocuments(actor, next)) === "kept")
      throw new AppError("CONFLICT", PUBLICATION_REFUSALS.publishing);
  } else {
    const toCheck = (view?.items ?? [])
      .filter(
        ({ key, state }) => state === "needs_check" && !key.endsWith(":gmc"),
      )
      .map(({ key }) => key.slice(0, key.indexOf(":")));
    warnings = await changeLiveModel(actor, {
      before,
      next,
      scope: input.field as FixScope,
      stages: new Set(changes.map(({ stage }) => stage)),
      toCheck,
    });
  }

  return adminDB.runTransaction(async (transaction) => {
    const doc = await transaction.get(drafts().doc(draftId));
    if (!doc.exists) throw draftIsGone();
    if (draftOf(doc).revision !== before.revision)
      throw new AppError(
        "CONFLICT",
        "Ten model zmieniono w innym oknie. Odśwież.",
      );
    const result = { ...next, ...written(actor, before, input.saveId) };
    setDraft(transaction, result);
    return { ...savedOf(result), warnings };
  });
}

/**
 * "Odrzuć zmianę". A file chosen in the correction is saved in the photo at once, so each photo goes back to the version
 * that the offers have. A photo without one stays as it is, e.g. when nothing was made yet.
 */
export async function discardFix(
  actor: Actor,
  { id: draftId, windowId }: Lock,
): Promise<void> {
  authorize(actor, "panel.access");
  await requireLock(actor, draftId, windowId);
  const draft = await readDraft(draftId);
  if (!draft?.publication) return;
  const { productId } = draft.publication;
  if (publicationState(await readPublication(draft)) === "publishing")
    throw new AppError("CONFLICT", PUBLICATION_REFUSALS.publishing);
  const product = await getProduct(actor, productId);
  const published = new Set(
    product?.editedPhotos?.map(({ filePath }) => filePath),
  );
  const colorOf = new Map(
    draft.colors.flatMap((color) =>
      color.photoIds.map((id) => [id, variantName(color)] as const),
    ),
  );
  if (published.size === 0 || colorOf.size === 0) return;

  await adminDB.runTransaction(async (transaction) => {
    const docs = await transaction.getAll(
      ...[...colorOf.keys()].map((id) => draftPhotos().doc(id)),
    );
    for (const doc of docs.filter(({ exists }) => exists)) {
      const { id, versions, versionId, rawPath } = photoOf(doc);
      const files: Array<{ versionId?: string; path: string }> = versions.map(
        (version) => ({ versionId: version.id, path: version.path }),
      );
      if (rawPath) files.push({ path: rawPath });
      const inOffers = files.filter((file) =>
        published.has(
          editedPathOf(productId, colorOf.get(id) ?? "", { id, ...file }),
        ),
      );
      if (
        inOffers.length === 0 ||
        inOffers.some((file) => file.versionId === versionId)
      )
        continue;
      transaction.update(doc.ref, {
        versionId: inOffers[0].versionId ?? FieldValue.delete(),
        state: "ready",
        failure: FieldValue.delete(),
        updatedAt: new Date().toISOString(),
      });
    }
  });
}

/** The corrected draft, complete and with the same checks as an autosave. */
async function applyChanges(
  actor: Actor,
  before: PublishedDraft,
  changes: SaveFix["changes"],
): Promise<PublishedDraft> {
  for (const change of changes) {
    requireOwnData(before, change);
    if (!hasSameColors(before, change))
      throw new AppError(
        "INVALID",
        "Kolory modelu się zmieniły. Odśwież stronę.",
      );
    await requireOwnPhotos(before, change);
  }
  const apply = (context: typeof NO_CONTEXT) =>
    changes.reduce(
      (draft, change) => changeStage(draft, change, () => context),
      before,
    );
  const context = await readContext(actor, apply(NO_CONTEXT), {
    withParameters: changes.some(({ stage }) => stage === "parameters"),
  });
  const next = apply(context);
  const problems = CARD_STAGES.flatMap((stage) =>
    findStageProblems(next, stage, context),
  ).filter(({ temporary }) => !temporary);
  if (problems.length > 0)
    throw new AppError(
      "INVALID",
      `Brakuje: ${problems.map(({ message }) => message).join("; ")}.`,
    );
  return next;
}

const differs = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);

const CHANNELS: PriceChannel[] = ["AL1", "DTC", "POS"];
const SALE_TERMS = [
  "shippingRateId",
  "returnPolicyId",
  "impliedWarrantyId",
] as const;

/** Sizes whose number of pairs the person has changed. */
const changedSizes = (
  before: ProductDraftWithId,
  next: ProductDraftWithId,
  index: number,
): string[] => {
  const [old, stock] = [before, next].map((draft) =>
    stockOf(draft, draft.colors[index]),
  );
  return Object.keys(stock).filter((size) => stock[size] !== old[size]);
};

/** "other": a field that is opened only by "all". */
function changedFields(
  before: ProductDraftWithId,
  next: ProductDraftWithId,
): Array<StageField | "other"> {
  const fields: Array<StageField | "other"> = [];
  const add = (field: StageField | "other", a: unknown, b: unknown) => {
    if (differs(a, b)) fields.push(field);
  };
  before.colors.forEach((color, index) => {
    const other = next.colors[index];
    add(`photos:${color.id}`, color.photoIds, other.photoIds);
    add(`title:${color.id}`, color.title, other.title);
    add(`merchantTitle:${color.id}`, color.merchantTitle, other.merchantTitle);
    const row = next.basics.stockPerColor ? color.id : "shared";
    for (const size of changedSizes(before, next, index))
      fields.push(`stock:${row}:${size}`);
  });
  for (const field of [
    "purchasePrice",
    "suggestedPrice",
    "sizingTableId",
  ] as const)
    add(field, before.basics[field], next.basics[field]);
  add("other", before.basics.stockPerColor, next.basics.stockPerColor);

  add("categoryId", before.categoryId, next.categoryId);
  add(
    "responsibleProducer",
    before.responsibleProducer,
    next.responsibleProducer,
  );
  const [old, values] = [before, next].map(
    ({ parameters }): Record<string, unknown> => ({
      ...parameters.optional,
      ...parameters.required,
    }),
  );
  for (const name of new Set([...Object.keys(old), ...Object.keys(values)]))
    add(`parameter:${name}`, old[name], values[name]);
  add("other", before.features, next.features);
  add("other", before.otherInfo, next.otherInfo);

  const idsOf = ({ description }: ProductDraftWithId) =>
    description.map(({ id }) => id);
  add("description", idsOf(before), idsOf(next));
  for (const section of next.description)
    add(
      `section:${section.id}`,
      before.description.find(({ id }) => id === section.id)?.row,
      section.row,
    );

  const [oldPrices, prices] = [before, next].map(draftPrices);
  for (const channel of CHANNELS)
    add(`price:${channel}`, oldPrices[channel], prices[channel]);
  for (const term of SALE_TERMS)
    add(term, before.offerSettings[term], next.offerSettings[term]);
  add("other", before.offerSettings.warrantyId, next.offerSettings.warrantyId);
  add(
    "other",
    before.offerSettings.addToMerchantCenter,
    next.offerSettings.addToMerchantCenter,
  );
  return fields;
}

type LiveChange = {
  before: PublishedDraft;
  next: PublishedDraft;
  scope: FixScope;
  /** Every stage of the request, also one without a change: a replaced photo and a saved table are not in the draft. */
  stages: Set<CardStage>;
  /** Offers with a size that waits in "Wymaga sprawdzenia". */
  toCheck: string[];
};

async function changeLiveModel(
  actor: Actor,
  change: LiveChange,
): Promise<string[]> {
  const { before, next, scope } = change;
  const { productId, offers } = next.publication;
  const fields = changedFields(before, next);
  requireAllowed(change, fields);
  const product = await requireProduct(actor, productId);
  const warnings: string[] = [];
  const collect = (result: { warnings: string[] }) =>
    warnings.push(...result.warnings);

  const changesOfColors = [];
  for (const [index, color] of next.colors.entries()) {
    const offer = await getOffer(actor, offers[color.id]?.offerId ?? "-");
    if (!offer)
      throw new AppError("NOT_FOUND", `Brak oferty: ${variantName(color)}.`);
    const values = termsOf(fields, next, color, offer);
    const sizes = changedSizes(before, next, index);
    const merchantTitle = changedMerchantTitle(change, color);
    // Google gets an address of the model, which is not in the shop yet.
    if (merchantTitle && product.creationStage !== "done")
      throw new AppError("INVALID", PUBLICATION_REFUSALS.uncertain);
    // Both make the missing offers of the color, and one of them may exist already.
    if ((values || sizes.length > 0) && change.toCheck.includes(offer.id))
      throw new AppError("INVALID", PUBLICATION_REFUSALS.uncertain);
    changesOfColors.push({ color, offer, values, sizes, merchantTitle });
  }

  if (change.stages.has("photos"))
    collect(await changePhotos(actor, productId, next, scope));
  if (
    fields.some(
      (field) =>
        field === "categoryId" ||
        field === "responsibleProducer" ||
        field === "other" ||
        field.startsWith("parameter:"),
    )
  )
    collect(await changeParameters(actor, product, before, next));
  const { purchasePrice, suggestedPrice } = next.basics;
  if (fields.includes("purchasePrice") || fields.includes("suggestedPrice"))
    await updateProduct(actor, productId, {
      purchasePrice: purchasePrice ?? 0,
      suggestedPrice: suggestedPrice ?? 0,
    });

  for (const {
    color,
    offer,
    values,
    sizes,
    merchantTitle,
  } of changesOfColors) {
    const offerId = offer.id;
    if (values) collect(await editOffer(actor, { offerId, ...values }));
    if (sizes.length > 0) {
      const stock = stockOf(next, color);
      // Only the changed sizes: pairs of the others may have been sold.
      const availability = Object.fromEntries(
        sizes.map((size) => [
          size,
          { ...offer.availability[size], value: String(stock[size] ?? 0) },
        ]),
      );
      collect(await setAvailability(actor, { offerId, availability }));
    }
    if (merchantTitle)
      // Google refuses at times. "Ponów" sends the saved title again.
      await addToMerchantCenter(actor, { offerId, title: merchantTitle }).catch(
        (error: unknown) => {
          if (!(error instanceof AppError)) throw error;
          warnings.push(
            `${variantName(color)}, Merchant Center: ${error.message}`,
          );
        },
      );
  }

  // Last, because the texts hold the titles. The sizing table is in them too, and its window has saved it by now.
  const isTableFixed =
    change.stages.has("basics") &&
    (scope === "sizingTableId" || scope === "all");
  if (
    isTableFixed ||
    fields.some(
      (field) => field === "description" || /^(section|title):/.test(field),
    )
  ) {
    const { editedPhotos = [], description } = await requireProduct(
      actor,
      productId,
    );
    collect(
      await saveProductDescription(actor, {
        productId,
        description: change.stages.has("description")
          ? next.description.map(({ row }) => row)
          : (description ?? []),
        photos: editedPhotos,
      }),
    );
  }
  return warnings;
}

/** Refuses what the card keeps locked, so a request of another window or a made up one changes no live offer. */
function requireAllowed(
  { before, next, scope }: LiveChange,
  fields: Array<StageField | "other">,
): void {
  const isLocked = fields.some((field) =>
    field === "other"
      ? scope !== "all"
      : isFieldDisabled({ disabled: false, only: scope }, field),
  );
  if (isLocked)
    throw new AppError(
      "INVALID",
      "Część ofert już działa, więc można zmienić tylko błędne pole.",
    );
  if (fields.includes("sizingTableId"))
    throw new AppError(
      "INVALID",
      "Część ofert już działa, więc nie można wybrać innej tabeli rozmiarów. Popraw tę, która jest.",
    );
  if (
    before.offerSettings.addToMerchantCenter &&
    !next.offerSettings.addToMerchantCenter
  )
    throw new AppError(
      "INVALID",
      "Po wystawieniu nie można tu wyłączyć Merchant Center.",
    );
  const hasRemoved = before.colors.some(({ photoIds }, index) =>
    photoIds.some((id) => !next.colors[index].photoIds.includes(id)),
  );
  if (hasRemoved)
    throw new AppError(
      "INVALID",
      "Część ofert już działa, więc zdjęcie można podmienić, ale nie usunąć.",
    );
}

/** The input of `editOffer` with the changed fields, or null when the color has none. The rest is as in the shop. */
function termsOf(
  fields: Array<StageField | "other">,
  next: ProductDraftWithId,
  color: DraftColor,
  offer: OfferWithId,
) {
  const has = (field: StageField) => fields.includes(field);
  const prices = pricesOf(next);
  const changedPrices = Object.fromEntries(
    CHANNELS.filter((channel) => has(`price:${channel}`)).map((channel) => [
      channel,
      prices[channel],
    ]),
  );
  const { shippingRateId, returnPolicyId, impliedWarrantyId, warrantyId } =
    next.offerSettings;
  const isWarrantyChanged =
    fields.includes("other") &&
    (offer.warranty?.AL1 ?? "") !== (warrantyId ?? "");
  if (
    !has(`title:${color.id}`) &&
    Object.keys(changedPrices).length === 0 &&
    !SALE_TERMS.some(has) &&
    !isWarrantyChanged
  )
    return null;
  return {
    title: has(`title:${color.id}`) ? color.title.trim() : offer.title,
    sellingPrices: { ...offer.sellingPrices, ...changedPrices },
    shippingRates:
      has("shippingRateId") && shippingRateId
        ? { ...offer.shippingRates, AL1: { allegroId: shippingRateId } }
        : offer.shippingRates,
    returnPolicy:
      has("returnPolicyId") && returnPolicyId
        ? { ...offer.returnPolicy, AL1: returnPolicyId }
        : offer.returnPolicy,
    impliedWarranty:
      has("impliedWarrantyId") && impliedWarrantyId
        ? { ...offer.impliedWarranty, AL1: impliedWarrantyId }
        : offer.impliedWarranty,
    warranty: isWarrantyChanged
      ? { ...offer.warranty, AL1: warrantyId ?? "" }
      : offer.warranty,
  };
}

/** New versions get new addresses, so the old files go only after the offers have the new ones. */
async function changePhotos(
  actor: Actor,
  productId: string,
  next: PublishedDraft,
  scope: FixScope,
): Promise<{ warnings: string[] }> {
  const colors = next.colors.filter(
    ({ id }) => scope === "all" || scope === `photos:${id}`,
  );
  const photos = await readPhotos(colors.flatMap(({ photoIds }) => photoIds));
  const copies = copiesOf(productId, colors, photos);
  await copyFiles(copies.files);
  // Read after the copies: another draft may have added a color to the model.
  const product = await requireProduct(actor, productId);
  const names = colors.map(variantName);
  const withNew = <T extends { colorVariantName?: string }>(
    old: T[] | undefined,
    added: T[],
  ): T[] => [
    ...(old ?? []).filter(
      ({ colorVariantName }) => !names.includes(colorVariantName ?? ""),
    ),
    ...added,
  ];
  const raw = await saveProductPhotos(actor, {
    productId,
    kind: "raw-photos",
    photos: withNew(product.rawPhotos, copies.rawPhotos),
  });
  const editedPhotos = withNew(product.editedPhotos, copies.editedPhotos);
  const edited = await saveProductPhotos(actor, {
    productId,
    kind: "edited-photos",
    photos: editedPhotos,
  });
  // The old file of the picture in the lists of the panel is gone.
  const wasOurs = product.editedPhotos?.some(
    ({ filePath }) => filePath === product.samplePhoto,
  );
  if (
    wasOurs &&
    !editedPhotos.some(({ filePath }) => filePath === product.samplePhoto)
  )
    await updateProduct(actor, productId, {
      samplePhoto: copies.editedPhotos[0].filePath,
    });
  return { warnings: [...raw.warnings, ...edited.warnings] };
}

async function changeParameters(
  actor: Actor,
  product: ProductWithId,
  before: ProductDraftWithId,
  next: ProductDraftWithId,
): Promise<{ warnings: string[] }> {
  const category =
    next.categoryId && next.categoryId !== before.categoryId
      ? await getCategory(actor, next.categoryId)
      : null;
  const { parameters, responsibleProducer, features, otherInfo } = next;
  return saveProductParameters(actor, {
    productId: product.id,
    product: {
      ...(category
        ? { categoryId: category.id, rootCategory: category.rootCategory }
        : {}),
      ...(differs(before.parameters, parameters) ? { parameters } : {}),
      ...(responsibleProducer !== before.responsibleProducer &&
      responsibleProducer
        ? {
            responsibleProducer: {
              ...product.responsibleProducer,
              AL1: responsibleProducer,
            },
          }
        : {}),
      ...(differs(before.features, features) ? { features } : {}),
      ...(otherInfo !== before.otherInfo ? { otherInfo: otherInfo ?? "" } : {}),
    },
  });
}

/** The title for Google when it has changed or when Merchant Center was turned on. */
function changedMerchantTitle(
  { before, next }: LiveChange,
  color: DraftColor,
): string | null {
  if (!next.offerSettings.addToMerchantCenter) return null;
  const title = merchantTitleOf(color).trim();
  const old = before.colors.find(({ id }) => id === color.id);
  const isSent =
    before.offerSettings.addToMerchantCenter &&
    old &&
    merchantTitleOf(old).trim() === title;
  return isSent ? null : title;
}
