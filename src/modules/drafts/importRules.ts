import {
  type ColorFields,
  isSameColor,
  repeatedColorNames,
  variantName,
} from "./colors";
import type { DraftPhoto, ImportCard } from "./schemas";

/** A model with the same brand and code (spec §3). `kind` decides what the import proposes. */
export type ExistingModel = {
  /** draft: join it. product: a draft with only the new color. legacy: a warning and a new model. */
  kind: "draft" | "product" | "legacy";
  id: string;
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

/**
 * What stops a model of the import from being approved (K4, K33). `existing` are the models with the same key, read by
 * `findExistingModels`. The window and `approveImport` use the same function.
 */
export function findImportProblems(
  card: ImportCard,
  photos: Record<string, Pick<DraftPhoto, "state">>,
  existing: ExistingModel[],
): ImportProblem[] {
  const problems: ImportProblem[] = [];
  if (!card.brand.trim()) problems.push({ field: "brand", message: "marka" });
  if (!card.manufacturerCode.trim())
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
  if (open.length > 0 && decision?.kind !== "separate" && !joined)
    problems.push({
      field: "decision",
      message: "wybór: dołącz do istniejącego modelu albo utwórz osobny",
    });
  else if (decision?.kind === "join" && !joined)
    problems.push({
      field: "decision",
      message: "wybrany model już nie istnieje",
    });

  // A color that is already in the draft only gets more photos there, so it is not a repeated name.
  const theirs = (joined?.colors ?? []).filter(
    (color) =>
      joined?.kind === "product" ||
      !card.groups.some((group) => isSameColor(group, color)),
  );
  const repeated = repeatedColorNames([...card.groups, ...theirs]);
  for (const group of card.groups) {
    const add = (field: ImportProblem["field"], message: string) =>
      problems.push({ groupId: group.id, field, message });
    if (!group.color) add("color", "kolor");
    else if (
      joined?.kind === "product" &&
      joined.colors.some((color) => isSameColor(color, group))
    )
      add("color", `kolor ${variantName(group)} jest już w wystawionym modelu`);
    else if (repeated.includes(variantName(group)))
      add("color", `różne nazwy kolorów (dwa razy ${variantName(group)})`);

    const isUploaded = (id: string) =>
      photos[id] !== undefined && photos[id].state !== "uploading";
    if (group.photoIds.length === 0) add("photos", "zdjęcia");
    else if (!group.photoIds.every(isUploaded))
      add("photos", "zdjęcia się wgrywają");
  }
  return problems;
}
