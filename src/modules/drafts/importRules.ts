import type { ChangeIdentity } from "./action-schemas";
import {
  type ColorFields,
  isSameColor,
  repeatedColorNames,
  variantName,
} from "./colors";
import { isModelName, modelKey } from "./modelKey";
import type { DraftPhoto, ImportCard, ProductDraftWithId } from "./schemas";
import { inheritsModel } from "./stages";

/** A model with the same brand and code (spec §3). `kind` decides what the import proposes. */
export type ExistingModel = {
  /** draft: join it. product: a draft with only the new color. legacy: a warning and a new model. */
  kind: "draft" | "product" | "legacy";
  id: string;
  /**
   * The model it belongs to, so one model and the drafts with its further colors have the same one: the id of a product,
   * `addsColorTo` or `waitsForDraft` of a draft with a color, else the id of the draft. When the draft that is waited for
   * has an offer already, the id of its product.
   */
  modelId: string;
  brand: string;
  manufacturerCode: string;
  colors: ColorFields[];
  /** To tell duplicates apart. Null when the model has no photo. */
  imageUrl: string | null;
};

export type ImportProblem = {
  /** Whose field: the card, or one of its groups. */
  groupId?: string;
  field: "brand" | "manufacturerCode" | "color" | "photos" | "decision";
  message: string;
};

export type IdentityProblem = {
  colorId?: string;
  field: "brand" | "manufacturerCode" | "color" | "separate";
  message: string;
};

type Named = ColorFields & { id: string };

/**
 * Why colors cannot be in one model, by color id. The import and "Zmień" use the same rules:
 *
 * - a color that a published model with this brand and code has is refused, also for a separate model;
 * - `siblings` are the other places where colors of the same model wait: the same color is refused there, and two
 *   different ones cannot have one name, because offers know a color only by it.
 */
function findColorProblems(
  colors: Named[],
  existing: ExistingModel[],
  siblings: Array<{ where: string; colors: ColorFields[] }>,
): Map<string, string> {
  const published = existing
    .filter(({ kind }) => kind === "product")
    .flatMap((model) => model.colors);
  const isIn = (others: ColorFields[], color: ColorFields) =>
    others.some((other) => isSameColor(other, color));
  const repeated = repeatedColorNames([
    ...colors,
    ...siblings
      .flatMap((sibling) => sibling.colors)
      .filter((other) => !isIn(colors, other)),
  ]);

  const problems = new Map<string, string>();
  for (const color of colors) {
    const name = variantName(color);
    const sibling = siblings.find((other) => isIn(other.colors, color));
    const twice = colors.some(
      (other) => other.id !== color.id && isSameColor(other, color),
    );
    if (!color.color) problems.set(color.id, "kolor");
    else if (isIn(published, color))
      problems.set(color.id, `kolor ${name} jest już w wystawionym modelu`);
    else if (sibling)
      problems.set(color.id, `kolor ${name} jest już ${sibling.where}`);
    else if (twice) problems.set(color.id, `ten sam kolor dwa razy (${name})`);
    else if (repeated.includes(name))
      problems.set(color.id, `różne nazwy kolorów (dwa razy ${name})`);
  }
  return problems;
}

/** The colors of the model in its other places. The product and the drafts, without the one that is changed. */
const siblingsOf = (
  existing: ExistingModel[],
  modelId: string,
  changedId: string,
) =>
  existing
    .filter(
      (model) =>
        model.kind !== "legacy" &&
        model.modelId === modelId &&
        model.id !== changedId,
    )
    .map((model) => ({
      where:
        model.kind === "product"
          ? "w wystawionym modelu"
          : "w innej wersji roboczej tego modelu",
      colors: model.colors,
    }));

/**
 * What stops a model of the import from being approved (K4, K33). The window and `approveImport` use the same function.
 */
export function findImportProblems(
  card: ImportCard,
  {
    photos,
    existing,
    cards,
  }: {
    photos: Record<string, Pick<DraftPhoto, "state">>;
    /** Models with the key of this card, from `findExistingModels`. */
    existing: ExistingModel[];
    /** All cards of the saved import, with this one. */
    cards: ImportCard[];
  },
): ImportProblem[] {
  const problems: ImportProblem[] = [];
  if (!isModelName(card.brand))
    problems.push({ field: "brand", message: "marka" });
  if (!isModelName(card.manufacturerCode))
    problems.push({ field: "manufacturerCode", message: "kod producenta" });
  if (card.groups.length === 0)
    problems.push({ field: "photos", message: "zdjęcia" });

  const { decision } = card;
  const open = existing.filter(({ kind }) => kind !== "legacy");
  const joined =
    decision?.kind === "join"
      ? open.find(
          ({ kind, id }) => kind === decision.target && id === decision.id,
        )
      : undefined;
  // Of two cards with one brand and code the later one asks. Joining the earlier one moves the groups into its card, so
  // it is not a decision that could be saved here.
  const key = modelKey(card.brand, card.manufacturerCode);
  const index = cards.findIndex(({ id }) => id === card.id);
  const earlier = cards.filter(
    (other, at) =>
      at < index &&
      key !== null &&
      modelKey(other.brand, other.manufacturerCode) === key,
  );
  if (decision?.kind === "join") {
    if (!joined)
      problems.push({
        field: "decision",
        message: "wybrany model już nie istnieje",
      });
  } else if (!decision && open.length > 0)
    problems.push({
      field: "decision",
      message: "wybór: dołącz do istniejącego modelu albo utwórz osobny",
    });
  else if (!decision && earlier.length > 0)
    problems.push({
      field: "decision",
      message:
        "wybór: połącz z takim samym modelem w imporcie albo utwórz osobny",
    });

  const siblings = joined
    ? siblingsOf(existing, joined.modelId, joined.id)
    : [];
  if (joined) {
    for (const other of earlier) {
      const target = other.decision?.kind === "join" ? other.decision : null;
      const model = open.find(({ id }) => id === target?.id);
      if (model?.modelId !== joined.modelId) continue;
      // Photos of one color from two cards come together in the draft both join.
      const isSharedDraft = joined.kind === "draft" && model.id === joined.id;
      siblings.push({
        where: "w innym modelu tego importu",
        colors: isSharedDraft
          ? other.groups.filter(
              (group) => !card.groups.some((own) => isSameColor(own, group)),
            )
          : other.groups,
      });
    }
    // The same color in the draft only gets more photos. A published one is refused below.
    siblings.push({
      where: "w tym modelu",
      colors: joined.colors.filter(
        (color) => !card.groups.some((group) => isSameColor(group, color)),
      ),
    });
  }
  const colorProblems = findColorProblems(card.groups, existing, siblings);
  for (const group of card.groups) {
    const add = (field: ImportProblem["field"], message: string) =>
      problems.push({ groupId: group.id, field, message });
    const colorProblem = colorProblems.get(group.id);
    if (colorProblem) add("color", colorProblem);

    const isUploaded = (id: string) =>
      photos[id] !== undefined && photos[id].state !== "uploading";
    if (group.photoIds.length === 0) add("photos", "zdjęcia");
    else if (!group.photoIds.every(isUploaded))
      add("photos", "zdjęcia się wgrywają");
  }
  return problems;
}

/**
 * What "Zmień" next to the name of the model opens. none: after the first "Wystaw", because the product and the SKU have
 * the names already. colors: a draft with a new color of a model keeps the brand and the code of that model.
 */
export const identityScope = (
  draft: Pick<
    ProductDraftWithId,
    "addsColorTo" | "waitsForDraft" | "publication"
  >,
): "all" | "colors" | "none" => {
  if (draft.publication) return "none";
  return inheritsModel(draft) ? "colors" : "all";
};

/**
 * What stops "Zmień". The window and `changeIdentity` use the same function. `existing` are the models with the new brand
 * and code, from `findExistingModels`, and always the drafts that wait for this one, because they get the new brand and
 * code too. The changed draft may be among them.
 */
export function findIdentityProblems(
  draft: ProductDraftWithId,
  change: Pick<
    ChangeIdentity,
    "brand" | "manufacturerCode" | "colors" | "separate"
  >,
  existing: ExistingModel[],
): IdentityProblem[] {
  const problems: IdentityProblem[] = [];
  const brand = change.brand.trim();
  const code = change.manufacturerCode.trim();
  if (!isModelName(brand)) problems.push({ field: "brand", message: "marka" });
  if (!isModelName(code))
    problems.push({ field: "manufacturerCode", message: "kod producenta" });
  if (
    identityScope(draft) !== "all" &&
    (brand !== draft.brand || code !== draft.manufacturerCode)
  )
    problems.push({
      field: "brand",
      message: "marka i kod są takie jak w modelu, do którego należy kolor",
    });

  const modelId =
    existing.find(({ id }) => id === draft.id)?.modelId ?? draft.id;
  const isNewKey = modelKey(brand, code) !== draft.modelKey;
  const isOther = (model: ExistingModel) =>
    model.kind !== "legacy" && model.modelId !== modelId;
  // Joining goes only through the import: here it would merge two drafts that both have data.
  if (isNewKey && existing.some(isOther) && !change.separate)
    problems.push({
      field: "separate",
      message: "model o tej marce i kodzie już istnieje, potwierdź osobny",
    });

  for (const [colorId, message] of findColorProblems(
    change.colors,
    existing,
    siblingsOf(existing, modelId, draft.id),
  ))
    problems.push({ colorId, field: "color", message });
  return problems;
}
