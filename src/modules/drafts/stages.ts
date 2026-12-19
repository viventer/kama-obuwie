import type { SizingTable } from "@/modules/catalog/schemas";
import { type ColorFields, repeatedColorNames, variantName } from "./colors";
import {
  missingPhotoNumbers,
  sectionImages,
  sectionName,
  sectionText,
} from "./description";
import { type ExistingModel, isModelName, otherModelsOf } from "./modelKey";
import { changedParameters, hasValue } from "./parameters";
import { defaultPriceOf } from "./prices";
import {
  CARD_STAGES,
  type CardStage,
  DRAFT_STAGES,
  type DraftColor,
  type DraftPhoto,
  type DraftStage,
  type DraftStock,
  type ProductDraft,
  type ProductDraftWithId,
} from "./schemas";

/** Allegro gets "title size": at most 75 characters and at least 3 words. */
const MAX_NAME_LENGTH = 75;
export const MAX_TITLE_LENGTH = 72;
export const MIN_TITLE_LENGTH = 12;
const MIN_TITLE_WORDS = 3;
export const MERCHANT_TITLE_LENGTH = { min: 3, max: 140 };
/** Allegro refuses a lower price, and the other channels keep the same limit. */
const MIN_PRICE = 1;

const CHANNELS = { AL1: "Allegro", DTC: "sklep", POS: "POS" } as const;
export type PriceChannel = keyof typeof CHANNELS;

export const STAGE_LABELS: Record<CardStage, string> = {
  photos: "Zdjęcia",
  basics: "Dane podstawowe",
  parameters: "Parametry",
  titles: "Tytuł",
  description: "Opis",
  publish: "Wystawienie",
};

/**
 * Where a problem is. The element of the field has it in `data-field`, so a click on the problem leads there, and
 * "Popraw" of a publication unlocks only it.
 */
export type StageField =
  | `photos:${string}` // color id
  | "brand"
  | "manufacturerCode"
  | "existingModel" // "Dołącz" or "To osobny model" of another model with this brand and code
  | "purchasePrice"
  | "suggestedPrice"
  | "sizingTableId"
  | `stock:${string}:${string}` // color id or "shared", size
  | "categoryId"
  | `parameter:${string}` // name
  | "responsibleProducer"
  | `title:${string}` // color id
  | `merchantTitle:${string}` // color id
  | "description"
  | `section:${string}` // section id
  | `accept:${string}` // section id: its "Akceptuj" or "Zastąp tekst", only in the card
  | `price:${PriceChannel}`
  | "shippingRateId"
  | "returnPolicyId"
  | "impliedWarrantyId"
  | "publish"; // the whole stage, e.g. a color that waits for its model

export type StageProblem = {
  stage: CardStage;
  field: StageField;
  /** In Polish, after "Brakuje:". */
  message: string;
  /** Nobody can tell now, e.g. Allegro does not answer. Stops "Gotowe", but does not take back an earlier one. */
  temporary?: true;
};

/**
 * What a correction after a publication opens (spec §2, step 12): the wrong field, or "all" when nobody knows which one
 * it is. The brand, the code and the colors are not fields of a stage, so "all" never opens them.
 */
export type FixScope = StageField | "all";

/**
 * `disabled` of the stage always wins. Some fields open others: the title of a color its Merchant Center title, the
 * category its parameters, because another category can need new ones, and the description all its sections.
 */
export const isFieldDisabled = (
  { disabled, only }: { disabled: boolean; only: FixScope | null },
  field: StageField,
): boolean =>
  disabled ||
  (only !== null &&
    only !== "all" &&
    field !== only &&
    field !== only.replace(/^title:/, "merchantTitle:") &&
    !(only === "categoryId" && field.startsWith("parameter:")) &&
    !(only === "description" && field.startsWith("section:")));

/**
 * What the rules need and the draft does not hold. The card and the server give the same, except `proposedSections`,
 * which only the card knows.
 */
export type StageContext = {
  /** By id. A photo that is not here counts as not uploaded. */
  photos: Record<string, Pick<DraftPhoto, "state">>;
  /** The chosen table, or null when nothing is chosen or the table is gone. */
  sizingTable: Pick<SizingTable, "insoleLengths" | "allegroId"> | null;
  /**
   * Names of the required Allegro parameters of the chosen category, without `allegroParametersToSkip`. Null when
   * Allegro did not answer.
   */
  requiredParameters: string[] | null;
  /**
   * Ids of the sections whose AI proposal waits for "Akceptuj" in the card. It changes only what a missing text says,
   * never whether it is missing: a proposal is not text until a person accepts it (F4 §10).
   */
  proposedSections?: ReadonlySet<string>;
  /**
   * Models with the key of the draft: on the server `readOpenModels(...).existing(key)`, in the card
   * `findExistingModels`. Absent or null: nobody checked, so nothing is said about them, and autosave never asks.
   */
  existingModels?: ExistingModel[] | null;
};

/** The context from what the card has read. The photos with the removed ones, the parameters of any category. */
export function stageContextOf(
  draft: ProductDraft,
  {
    photos,
    sizingTables,
    parameters,
    existingModels,
  }: {
    photos: Array<Pick<DraftPhoto, "state"> & { id: string }>;
    sizingTables: Array<StageContext["sizingTable"] & { id: string }>;
    parameters: {
      categoryId: string;
      parameters: Array<{ name: string; required: boolean }> | null;
    } | null;
    existingModels?: ExistingModel[] | null;
  },
): StageContext {
  const ofCategory =
    parameters?.categoryId === draft.categoryId ? parameters?.parameters : null;
  return {
    photos: Object.fromEntries(photos.map((photo) => [photo.id, photo])),
    sizingTable:
      sizingTables.find(({ id }) => id === draft.basics.sizingTableId) ?? null,
    requiredParameters:
      ofCategory?.filter(({ required }) => required).map(({ name }) => name) ??
      null,
    existingModels,
  };
}

/** A draft with only new colors of a model. Its sizing table, parameters and description come from the model. */
export const inheritsModel = (
  draft: Pick<ProductDraft, "addsColorTo" | "waitsForDraft">,
): boolean => Boolean(draft.addsColorTo || draft.waitsForDraft);

/** The whole stage is inherited, so it is read only. In "basics" only the sizing table is. */
export const isInheritedStage = (
  draft: Pick<ProductDraft, "addsColorTo" | "waitsForDraft">,
  stage: CardStage,
): boolean =>
  inheritsModel(draft) && (stage === "parameters" || stage === "description");

export const sizesOf = (table: StageContext["sizingTable"]): string[] =>
  (table?.insoleLengths ?? []).map(({ size }) => size);

/** The longest size of the table has to fit too. Without a table the limit is 72. */
export const titleLimit = (sizes: string[]): number =>
  Math.min(
    MAX_TITLE_LENGTH,
    MAX_NAME_LENGTH - Math.max(0, ...sizes.map((size) => size.length)) - 1,
  );

export const merchantTitleOf = (
  color: Pick<DraftColor, "title" | "merchantTitle">,
): string => color.merchantTitle ?? color.title;

export const stockOf = (
  draft: Pick<ProductDraft, "basics">,
  color: Pick<DraftColor, "stock">,
): DraftStock =>
  draft.basics.stockPerColor ? (color.stock ?? {}) : draft.basics.stock;

/** Sizes of a color that get an Allegro offer. The others have 0 or no number yet. */
export const sizesInStock = (
  draft: Pick<ProductDraft, "basics">,
  color: Pick<DraftColor, "stock">,
  sizes: string[],
): string[] => {
  const stock = stockOf(draft, color);
  return sizes.filter((size) => (stock[size] ?? 0) > 0);
};

/**
 * The shop and Allegro prices follow the purchase price (× 2.73) until somebody changes them; "Wystaw" writes them down
 * (`giveIds`). The POS price is the one of Dane podstawowe ("Cena w sklepie stacjonarnym", `suggestedPrice`).
 */
export function draftPrices({
  basics,
  offerSettings,
}: Pick<ProductDraft, "basics" | "offerSettings">): Record<
  PriceChannel,
  string | null
> {
  const { AL1, DTC } = offerSettings.prices;
  const byDefault = defaultPriceOf(basics.purchasePrice);
  return {
    AL1: AL1 !== undefined ? AL1 : byDefault,
    DTC: DTC !== undefined ? DTC : byDefault,
    POS: basics.suggestedPrice?.toString() ?? null,
  };
}

type Found = Omit<StageProblem, "stage">;
type Rule = (draft: ProductDraftWithId, context: StageContext) => Found[];

const photosWord = (count: number): string => {
  if (count === 1) return "1 zdjęcie";
  const few =
    [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100);
  return `${count} ${few ? "zdjęcia" : "zdjęć"}`;
};

/** Never empty, so a problem of a color always says which one. */
const nameOf = (color: ColorFields): string =>
  variantName(color) || "kolor bez nazwy";

const photoProblems: Rule = (draft, { photos }) =>
  draft.colors.flatMap((color) => {
    const field = `photos:${color.id}` as const;
    const name = nameOf(color);
    const states = color.photoIds.map((id) => photos[id]?.state ?? "uploading");
    const count = (state: DraftPhoto["state"]) =>
      states.filter((other) => other === state).length;
    const messages: string[] = [];
    if (states.length === 0) messages.push("brak zdjęć");
    if (count("uploading"))
      messages.push(`${photosWord(count("uploading"))} bez pliku`);
    if (count("processing"))
      messages.push(`${photosWord(count("processing"))} w obróbce`);
    if (count("failed"))
      messages.push(`${photosWord(count("failed"))} z błędem obróbki`);
    // The inherited description is locked, so only another photo helps.
    if (inheritsModel(draft))
      for (const number of missingPhotoNumbers(
        draft.description,
        color.photoIds.length,
      ))
        messages.push(`opis modelu wymaga zdjęcia nr ${number}`);
    return messages.map((text) => ({ field, message: `${name}: ${text}` }));
  });

const basicsProblems: Rule = (draft, { sizingTable, existingModels }) => {
  const { purchasePrice, suggestedPrice, sizingTableId, stockPerColor } =
    draft.basics;
  const found: Found[] = [];
  // An empty brand is never a problem: a model may have none.
  if (!isModelName(draft.manufacturerCode))
    found.push({ field: "manufacturerCode", message: "kod producenta" });
  // Only a draft whose brand and code can change: a new color of a model or a published one keeps those of the model.
  const canChangeIdentity = !inheritsModel(draft) && !draft.publication;
  if (
    canChangeIdentity &&
    existingModels &&
    draft.separateModelKey !== draft.modelKey &&
    otherModelsOf(draft, existingModels).length > 0
  )
    found.push({
      field: "existingModel",
      message:
        "model o tym kodzie już istnieje: dołącz, zmień kod albo potwierdź osobny model",
    });
  if (purchasePrice === null)
    found.push({ field: "purchasePrice", message: "cena zakupu" });
  if (suggestedPrice === null)
    found.push({
      field: "suggestedPrice",
      message: "cena w sklepie stacjonarnym",
    });
  else if (purchasePrice !== null && suggestedPrice <= purchasePrice)
    found.push({
      field: "suggestedPrice",
      message: "cena w sklepie stacjonarnym większa niż cena zakupu",
    });
  else if (suggestedPrice < MIN_PRICE)
    found.push({
      field: "suggestedPrice",
      message: `cena w sklepie stacjonarnym co najmniej ${MIN_PRICE} zł`,
    });

  const sizes = sizesOf(sizingTable);
  if (!sizingTableId)
    found.push({ field: "sizingTableId", message: "tabela rozmiarów" });
  else if (!sizingTable)
    found.push({
      field: "sizingTableId",
      message: "tabela rozmiarów (wybranej już nie ma)",
    });
  else if (sizes.length === 0)
    found.push({
      field: "sizingTableId",
      message: "rozmiary w tabeli rozmiarów",
    });

  const rows = stockPerColor
    ? draft.colors.map((color) => ({
        id: color.id,
        prefix: `${nameOf(color)}: `,
        stock: color.stock ?? {},
      }))
    : [{ id: "shared", prefix: "", stock: draft.basics.stock }];
  for (const { id, prefix, stock } of rows) {
    const empty = sizes.filter((size) => (stock[size] ?? null) === null);
    if (empty.length > 0)
      found.push({
        field: `stock:${id}:${empty[0]}`,
        message: `${prefix}liczba par, ${empty.length > 1 ? "rozmiary" : "rozmiar"} ${empty.join(", ")}`,
      });
  }
  return found;
};

const parameterProblems: Rule = (draft, { requiredParameters }) => {
  if (isInheritedStage(draft, "parameters")) return [];
  const found: Found[] = [];
  const values = { ...draft.parameters.optional, ...draft.parameters.required };
  if (!draft.categoryId)
    found.push({ field: "categoryId", message: "kategoria" });
  else if (!requiredParameters)
    found.push({
      field: "categoryId",
      message: "lista parametrów z Allegro",
      temporary: true,
    });
  else
    for (const name of requiredParameters)
      if (!hasValue(values[name]))
        found.push({ field: `parameter:${name}`, message: name });
  if (!draft.responsibleProducer)
    found.push({
      field: "responsibleProducer",
      message: "producent odpowiedzialny",
    });
  return found;
};

const titleProblems: Rule = (draft, { sizingTable }) => {
  const limit = titleLimit(sizesOf(sizingTable));
  return draft.colors.flatMap((color): Found[] => {
    const name = nameOf(color);
    const title = color.title.trim();
    const found: Found[] = [];
    const add = (message: string) =>
      found.push({
        field: `title:${color.id}`,
        message: `${name}: ${message}`,
      });
    if (!title) add("brak tytułu");
    else if (title.length > limit)
      add(`tytuł za długi o ${title.length - limit}`);
    else if (
      title.length < MIN_TITLE_LENGTH ||
      title.split(/\s+/).length < MIN_TITLE_WORDS
    )
      add("tytuł za krótki");

    if (draft.offerSettings.addToMerchantCenter) {
      const { length } = merchantTitleOf(color).trim();
      const { min, max } = MERCHANT_TITLE_LENGTH;
      // Without a title of its own it repeats the problem above.
      if (length < min && color.merchantTitle !== undefined)
        found.push({
          field: `merchantTitle:${color.id}`,
          message: `${name}: brak tytułu Merchant Center`,
        });
      else if (length > max)
        found.push({
          field: `merchantTitle:${color.id}`,
          message: `${name}: tytuł Merchant Center za długi o ${length - max}`,
        });
    }
    return found;
  });
};

const descriptionProblems: Rule = (draft, { proposedSections }) => {
  if (isInheritedStage(draft, "description")) return [];
  const sections = draft.description;
  return sections.flatMap((section): Found[] => {
    const found: Found[] = [];
    const messages: string[] = [];
    const text = sectionText(section);
    const name = sectionName(section, sections);
    if (
      (text === "empty" || text === "start") &&
      proposedSections?.has(section.id)
    )
      found.push({
        field: `accept:${section.id}`,
        message: `${name}: zaakceptuj propozycję`,
      });
    else if (text === "empty") messages.push("tekst");
    else if (text === "start") messages.push("dopisz parametry");

    const empty = sectionImages(section).filter((image) => !image).length;
    if (empty > 0) messages.push(empty > 1 ? "2 zdjęcia" : "zdjęcie");

    const colorsWithout = new Map<string, string[]>();
    for (const color of draft.colors)
      for (const number of missingPhotoNumbers(
        [section],
        color.photoIds.length,
      ))
        colorsWithout.set(number, [
          ...(colorsWithout.get(number) ?? []),
          nameOf(color),
        ]);
    for (const [number, names] of colorsWithout)
      messages.push(`brak zdjęcia nr ${number} (${names.join(", ")})`);

    return [
      ...found,
      ...messages.map(
        (message): Found => ({
          field: `section:${section.id}`,
          message: `${name}: ${message}`,
        }),
      ),
    ];
  });
};

const publishProblems: Rule = (draft, { sizingTable }) => {
  const found: Found[] = [];
  const prices = draftPrices(draft);
  // POS: Dane podstawowe check it.
  for (const channel of ["AL1", "DTC"] as const) {
    const price = prices[channel];
    if (price === null)
      found.push({
        field: `price:${channel}`,
        message: `cena: ${CHANNELS[channel]}`,
      });
    else if (Number(price) < MIN_PRICE)
      found.push({
        field: `price:${channel}`,
        message: `cena: ${CHANNELS[channel]}, co najmniej ${MIN_PRICE} zł`,
      });
  }
  const { shippingRateId, returnPolicyId, impliedWarrantyId } =
    draft.offerSettings;
  if (!shippingRateId)
    found.push({ field: "shippingRateId", message: "dostawa" });
  if (!returnPolicyId)
    found.push({ field: "returnPolicyId", message: "warunki zwrotów" });
  if (!impliedWarrantyId)
    found.push({ field: "impliedWarrantyId", message: "warunki reklamacji" });

  if (sizingTable && !sizingTable.allegroId)
    found.push({
      field: "sizingTableId",
      message: "tabela rozmiarów nie istnieje na Allegro",
    });
  const sizes = sizesOf(sizingTable);
  if (
    sizes.length > 0 &&
    !draft.colors.some((color) => sizesInStock(draft, color, sizes).length > 0)
  )
    found.push({
      field: "publish",
      message: "co najmniej jeden rozmiar ze stanem większym niż 0",
    });
  for (const name of repeatedColorNames(draft.colors))
    found.push({
      field: "publish",
      message: `różne nazwy kolorów (dwa razy ${name})`,
    });
  if (draft.waitsForDraft)
    found.push({
      field: "publish",
      message: "kolor czeka na wystawienie modelu",
    });
  return found;
};

const RULES: Record<CardStage, Rule> = {
  photos: photoProblems,
  basics: basicsProblems,
  parameters: parameterProblems,
  titles: titleProblems,
  description: descriptionProblems,
  publish: publishProblems,
};

/**
 * What a stage lacks, in the order of its fields. The card and the server use the same function. AI proposals are not
 * here on purpose: one that waits for a decision does not stop "Gotowe" (F5 §9).
 */
export const findStageProblems = (
  draft: ProductDraftWithId,
  stage: CardStage,
  context: StageContext,
): StageProblem[] =>
  RULES[stage](draft, context).map((problem) => ({ stage, ...problem }));

/** "Gotowe" that still holds (spec §2, step 8): nothing is missing and the description matches the parameters. */
export function stagesStillDone(
  draft: ProductDraftWithId,
  context: StageContext,
): DraftStage[] {
  return draft.doneStages.filter((stage) => {
    if (
      stage === "description" &&
      !isInheritedStage(draft, stage) &&
      changedParameters(draft.descriptionBasis, draft.parameters).length > 0
    )
      return false;
    return findStageProblems(draft, stage, context).every(
      ({ temporary }) => temporary,
    );
  });
}

/** Everything that stops the publication: open stages first, then what the stage Wystawienie lacks. */
export function findPublishBlockers(
  draft: ProductDraftWithId,
  context: StageContext,
): StageProblem[] {
  const done = stagesStillDone(draft, context);
  return CARD_STAGES.flatMap((stage): StageProblem[] => {
    const problems = findStageProblems(draft, stage, context);
    const isOpen = stage !== "publish" && !done.includes(stage);
    if (problems.length > 0 || !isOpen) return problems;
    return [
      {
        stage,
        field: "publish",
        message: `etap ${STAGE_LABELS[stage]}: kliknij „Gotowe”`,
      },
    ];
  });
}

export type StageStatus =
  | "inherited" // przejęte z modelu
  | "check" // sprawdź nowy kolor albo zmienione parametry
  | "done" // gotowe
  | "started" // w trakcie
  | "todo"; // nie zaczęte

/** The mark of a stage on the list and in the card. Reads only the draft, so the list needs no photos. */
export function stageStatus(
  draft: ProductDraft,
  stage: DraftStage,
): StageStatus {
  if (isInheritedStage(draft, stage)) return "inherited";
  if (draft.colorsToCheck[stage]?.length) return "check";
  if (
    stage === "description" &&
    changedParameters(draft.descriptionBasis, draft.parameters).length > 0
  )
    return "check";
  if (draft.doneStages.includes(stage)) return "done";
  return isStarted(draft, stage) ? "started" : "todo";
}

function isStarted(draft: ProductDraft, stage: DraftStage): boolean {
  const { basics, parameters, colors } = draft;
  switch (stage) {
    case "photos":
      return true;
    case "basics":
      return Boolean(
        draft.brand.trim() ||
          draft.manufacturerCode.trim() ||
          basics.purchasePrice !== null ||
          basics.suggestedPrice !== null ||
          basics.sizingTableId,
      );
    case "parameters":
      return Boolean(
        draft.categoryId ||
          Object.values({
            ...parameters.required,
            ...parameters.optional,
          }).some(hasValue),
      );
    case "titles":
      return colors.some(({ title }) => title.trim() !== "");
    case "description":
      return draft.description.some(
        (section) =>
          sectionText(section) === "written" ||
          sectionImages(section).some(Boolean),
      );
  }
}

/** "Dalej": the next open stage after this one, or the publication. */
export function nextStage(draft: ProductDraft, stage: CardStage): CardStage {
  const from = CARD_STAGES.indexOf(stage) + 1;
  const order = [...DRAFT_STAGES.slice(from), ...DRAFT_STAGES.slice(0, from)];
  return (
    order.find(
      (other) => other !== stage && !draft.doneStages.includes(other),
    ) ?? "publish"
  );
}
