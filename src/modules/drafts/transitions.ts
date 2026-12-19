import { isSameColor } from "./colors";
import { sectionText } from "./description";
import { modelKey } from "./modelKey";
import {
  type CardStage,
  type DescriptionBasis,
  DRAFT_STAGES,
  type DraftColor,
  type DraftStage,
  type ProductDraft,
  type ProductDraftWithId,
  type StageChange,
  type StageData,
} from "./schemas";
import { type StageContext, stagesStillDone } from "./stages";

/*
 * How a draft changes. The server saves the result, and the card shows it before the answer comes, so there is no
 * server code here. `revision`, `updatedAt` and `updatedBy` belong to the save and are not touched.
 */

const pickColors = <T>(
  draft: ProductDraft,
  pick: (color: DraftColor) => T,
): T[] => draft.colors.map(pick);

const READ: { [S in CardStage]: (draft: ProductDraft) => StageData<S> } = {
  photos: (draft) => ({
    colors: pickColors(draft, ({ id, photoIds }) => ({ id, photoIds })),
  }),
  basics: (draft) => ({
    basics: draft.basics,
    colors: pickColors(draft, ({ id, stock }) => ({ id, stock })),
    brand: draft.brand,
    manufacturerCode: draft.manufacturerCode,
    separateModelKey: draft.separateModelKey,
  }),
  parameters: ({
    categoryId,
    parameters,
    responsibleProducer,
    features,
    otherInfo,
  }) => ({ categoryId, parameters, responsibleProducer, features, otherInfo }),
  titles: (draft) => ({
    colors: pickColors(draft, ({ id, title, merchantTitle }) => ({
      id,
      title,
      merchantTitle,
    })),
    addToMerchantCenter: draft.offerSettings.addToMerchantCenter,
  }),
  description: ({ description, descriptionFacts }) => ({
    description,
    descriptionFacts: descriptionFacts ?? [],
  }),
  publish: ({ offerSettings }) => {
    const { addToMerchantCenter: _, ...data } = offerSettings;
    return data;
  },
};

/** The data of one stage, in the shape its save takes. */
export const stageDataOf = <S extends CardStage>(
  draft: ProductDraft,
  stage: S,
): StageData<S> => READ[stage](draft);

/** Whether the change lists exactly the colors of the draft. The server refuses another one. */
export function hasSameColors(
  draft: ProductDraft,
  { data }: StageChange,
): boolean {
  if (!("colors" in data)) return true;
  const ids = data.colors.map(({ id }) => id).sort();
  return (
    ids.join() ===
    draft.colors
      .map(({ id }) => id)
      .sort()
      .join()
  );
}

function withColors(
  draft: ProductDraft,
  changes: Array<Partial<DraftColor> & { id: string }>,
): DraftColor[] {
  const byId = new Map(changes.map((change) => [change.id, change]));
  return draft.colors.map((color) => ({ ...color, ...byId.get(color.id) }));
}

function merge<T extends ProductDraft>(
  draft: T,
  { stage, data }: StageChange,
): T {
  switch (stage) {
    case "photos":
      return { ...draft, colors: withColors(draft, data.colors) };
    case "basics":
      return {
        ...draft,
        brand: data.brand,
        manufacturerCode: data.manufacturerCode,
        modelKey: modelKey(data.brand, data.manufacturerCode) ?? "",
        separateModelKey: data.separateModelKey,
        basics: data.basics,
        colors: withColors(
          draft,
          data.colors.map(({ id, stock }) => ({ id, stock })),
        ),
      };
    case "parameters":
      return {
        ...draft,
        categoryId: data.categoryId,
        parameters: data.parameters,
        responsibleProducer: data.responsibleProducer,
        features: data.features,
        otherInfo: data.otherInfo,
      };
    case "titles":
      return {
        ...draft,
        colors: withColors(
          draft,
          data.colors.map(({ id, title, merchantTitle }) => ({
            id,
            title,
            merchantTitle,
          })),
        ),
        offerSettings: {
          ...draft.offerSettings,
          addToMerchantCenter: data.addToMerchantCenter,
        },
      };
    case "description":
      return {
        ...draft,
        description: data.description,
        descriptionFacts: data.descriptionFacts ?? draft.descriptionFacts,
      };
    case "publish":
      return {
        ...draft,
        offerSettings: {
          ...data,
          addToMerchantCenter: draft.offerSettings.addToMerchantCenter,
        },
      };
  }
}

/** From the first text of the description on, a changed parameter is noticed (K18). */
const basisOf = (draft: ProductDraft): DescriptionBasis | undefined =>
  draft.descriptionBasis ??
  (draft.description.some((section) => sectionText(section) === "written")
    ? { ...draft.parameters, confirmed: false }
    : undefined);

/**
 * One autosave: the data of the stage, the basis of the description and every "Gotowe" that no longer holds.
 *
 * `contextOf` gets the changed draft, because the change can choose another sizing table or category. The server reads
 * the ones of the change before its transaction.
 */
export function changeStage<T extends ProductDraftWithId>(
  draft: T,
  change: StageChange,
  contextOf: (draft: ProductDraft) => StageContext,
): T {
  const merged = merge(draft, change);
  const next = { ...merged, descriptionBasis: basisOf(merged) };
  return { ...next, doneStages: stagesStillDone(next, contextOf(next)) };
}

/**
 * "Gotowe" and "Cofnij". The caller has checked `findStageProblems` before "Gotowe". In the description it also means
 * that the texts match the parameters as they are now.
 */
export function markStage<T extends ProductDraft>(
  draft: T,
  stage: DraftStage,
  done: boolean,
): T {
  const others = draft.doneStages.filter((other) => other !== stage);
  if (!done) return { ...draft, doneStages: others };
  const { [stage]: _, ...colorsToCheck } = draft.colorsToCheck;
  return {
    ...draft,
    doneStages: DRAFT_STAGES.filter(
      (other) => other === stage || others.includes(other),
    ),
    colorsToCheck,
    ...(stage === "description"
      ? { descriptionBasis: { ...draft.parameters, confirmed: true } }
      : {}),
  };
}

/**
 * Colors approved in an import join the draft (spec §3). A new color takes back "Gotowe" in Zdjęcia, Dane podstawowe
 * and Tytuł, because nobody has checked them for it (K10). More photos of a color that is already there take back only
 * Zdjęcia. `doneStages` can still shrink: the description may use a photo number the new color does not have.
 */
export function joinColors<T extends ProductDraftWithId>(
  draft: T,
  added: DraftColor[],
  context: StageContext,
): T {
  const colors = [...draft.colors];
  const toCheck: Partial<Record<DraftStage, string[]>> = {
    ...draft.colorsToCheck,
  };
  const check = (stage: DraftStage, id: string) => {
    toCheck[stage] = [...new Set([...(toCheck[stage] ?? []), id])];
  };
  for (const color of added) {
    const index = colors.findIndex((other) => isSameColor(other, color));
    const same = colors[index];
    if (same) {
      colors[index] = {
        ...same,
        photoIds: [...new Set([...same.photoIds, ...color.photoIds])],
      };
      check("photos", same.id);
      continue;
    }
    colors.push(color);
    for (const stage of ["photos", "basics", "titles"] as const)
      check(stage, color.id);
  }
  const next = {
    ...draft,
    colors,
    colorsToCheck: toCheck,
    doneStages: draft.doneStages.filter((stage) => !toCheck[stage]?.length),
  };
  return { ...next, doneStages: stagesStillDone(next, context) };
}
