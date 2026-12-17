import type { ChangeIdentity } from "./action-schemas";
import {
  type ColorFields,
  isSameColor,
  repeatedColorNames,
  variantName,
} from "./colors";
import type { ExistingModel } from "./modelKey";
import type { DraftPhoto, ImportCard, ProductDraftWithId } from "./schemas";
import { inheritsModel } from "./stages";

export type ImportProblem = {
  /** Whose field: the card, or one of its groups. */
  groupId?: string;
  field: "color" | "photos";
  message: string;
};

export type IdentityProblem = {
  colorId: string;
  field: "color";
  message: string;
};

type Named = ColorFields & { id: string };

/**
 * Why colors cannot be in one model, by color id. The import, "Dołącz" and "Zmień" use the same rules:
 *
 * - a color that a published model with this brand and code has is refused, also for a separate model;
 * - `siblings` are the other places where colors of the same model wait: the same color is refused there, and two
 *   different ones cannot have one name, because offers know a color only by it.
 */
export function findColorProblems(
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
export const siblingsOf = (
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
 * What stops a model of the import from being approved (K4, K33): only its photos and its colors. Brand, code and an
 * existing model are decided in the card. The window and `approveImport` use the same function.
 */
export function findImportProblems(
  card: ImportCard,
  { photos }: { photos: Record<string, Pick<DraftPhoto, "state">> },
): ImportProblem[] {
  const problems: ImportProblem[] = [];
  if (card.groups.length === 0)
    problems.push({ field: "photos", message: "zdjęcia" });

  const colorProblems = findColorProblems(card.groups, [], []);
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
 * What can change the identity of the draft. all: brand and code in Dane podstawowe, "Dołącz" and the colors in "Zmień".
 * none: nothing after the first "Wystaw", because the product and the SKU have the names already. colors: only the
 * colors, because a draft with a new color of a model keeps the brand and the code of that model.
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
 * What stops "Zmień", which changes only the colors. The window and `changeIdentity` use the same function. `existing`
 * are the models with `draft.modelKey` (none while it is ""), and always the drafts that wait for this one. The changed
 * draft may be among them.
 */
export function findIdentityProblems(
  draft: ProductDraftWithId,
  change: Pick<ChangeIdentity, "colors">,
  existing: ExistingModel[],
): IdentityProblem[] {
  const modelId =
    existing.find(({ id }) => id === draft.id)?.modelId ?? draft.id;
  return [
    ...findColorProblems(
      change.colors,
      existing,
      siblingsOf(existing, modelId, draft.id),
    ),
  ].map(([colorId, message]) => ({ colorId, field: "color", message }));
}

/**
 * What stops "Dołącz jako nowy kolor" in Dane podstawowe. The card shows it and the server refuses with it. `existing`
 * are the models with the key of the draft, the draft itself among them.
 */
export function findJoinProblems(
  draft: ProductDraftWithId,
  target: ExistingModel,
  existing: ExistingModel[],
): string[] {
  const scope = identityScope(draft);
  if (scope === "none")
    return ["model był już wystawiany, nie można go dołączyć"];
  if (scope === "colors")
    return ["ten model to nowe kolory innego modelu, nie można go dołączyć"];
  if (target.kind === "legacy")
    return ["do starego produktu nie można dołączyć koloru"];
  if (target.id === draft.id || target.modelId === draft.id)
    return ["nie można dołączyć modelu do niego samego"];

  const siblings = [
    ...siblingsOf(existing, target.modelId, target.id),
    // The same color in the draft only gets more photos. A published one is refused by `findColorProblems`.
    {
      where: "w tym modelu",
      colors: target.colors.filter(
        (color) => !draft.colors.some((own) => isSameColor(own, color)),
      ),
    },
  ];
  return [...findColorProblems(draft.colors, existing, siblings).values()];
}
