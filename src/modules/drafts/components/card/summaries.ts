/** How a model and its stages are named on the list and in the column of open models. */
import { variantName } from "@/modules/drafts/colors";
import {
  DRAFT_STAGES,
  type DraftStage,
  type ProductDraft,
} from "@/modules/drafts/schemas";
import {
  draftPrices,
  inheritsModel,
  isInheritedStage,
  type StageStatus,
  stageStatus,
  stockOf,
} from "@/modules/drafts/stages";
import type { DraftPublicationView } from "@/modules/drafts/types";

export type Mark = StageStatus | "ready" | "busy" | "error";

export const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  inherited: "przejęte z modelu",
  check: "sprawdź",
  done: "gotowe",
  started: "w trakcie",
  todo: "nie zaczęte",
};

export const modelName = ({
  brand,
  manufacturerCode,
}: Pick<ProductDraft, "brand" | "manufacturerCode">): string =>
  `${brand} ${manufacturerCode}`;

/** "2 kolory", "5 kolorów". */
export function plural(
  count: number,
  [one, few, many]: [string, string, string],
): string {
  if (count === 1) return `1 ${one}`;
  const isFew =
    [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100);
  return `${count} ${isFew ? few : many}`;
}

/** Offers of the publication that exist or were tried, from F9 while it keeps the action. */
export function publicationProgress(view: DraftPublicationView): {
  finished: number;
  total: number;
  failed: number;
} {
  const { action, publishedOffers, missingOffers } = view;
  if (!action)
    return {
      finished: publishedOffers,
      total: publishedOffers + missingOffers.length,
      failed: missingOffers.length,
    };
  const { counts, total } = action;
  return {
    finished: counts.succeeded + counts.warning,
    total,
    failed: counts.data_error + counts.transient_error + counts.needs_check,
  };
}

/** "publikacja 3/12", "nieudane: 2" or null when the model has no publication. */
export function publicationNote(
  view: DraftPublicationView | null,
): string | null {
  if (!view) return null;
  const { finished, total, failed } = publicationProgress(view);
  if (view.action?.state === "running")
    return `publikacja ${finished}/${total}`;
  if (view.action?.state === "stopped") return "publikacja zatrzymana";
  return failed ? `nieudane: ${failed}` : "publikacja niepełna";
}

/** The line under the name of a model. */
export function modelNote(
  draft: ProductDraft,
  publication: DraftPublicationView | null,
): string {
  const note = publicationNote(publication);
  if (note) return note;
  if (inheritsModel(draft))
    return `nowy kolor: ${draft.colors.map(variantName).join(", ")}`;
  return plural(draft.colors.length, ["kolor", "kolory", "kolorów"]);
}

/** Stages that still wait for "Gotowe". Inherited ones have no button. */
export const openStages = (draft: ProductDraft): DraftStage[] =>
  DRAFT_STAGES.filter(
    (stage) =>
      !isInheritedStage(draft, stage) && !draft.doneStages.includes(stage),
  );

/** The mark of the publication, from the draft alone: the list has no photos and no sizing tables. */
export function publishStatus(
  draft: ProductDraft,
  publication: DraftPublicationView | null,
): { mark: Mark; text: string } {
  if (publication) {
    if (publication.action?.state === "running")
      return { mark: "busy", text: "trwa publikacja" };
    if (publication.action?.state === "stopped")
      return { mark: "started", text: "publikacja zatrzymana" };
    return { mark: "error", text: "nieudane oferty" };
  }
  if (draft.waitsForDraft)
    return { mark: "todo", text: "czeka na wystawienie modelu" };
  const isReady =
    openStages(draft).length === 0 &&
    DRAFT_STAGES.every((stage) => stageStatus(draft, stage) !== "check") &&
    Object.values(draftPrices(draft)).every((price) => price !== null) &&
    draft.colors.some((color) =>
      Object.values(stockOf(draft, color)).some((pairs) => (pairs ?? 0) > 0),
    );
  return isReady
    ? { mark: "ready", text: "można wystawiać" }
    : { mark: "todo", text: "jeszcze nie można wystawić" };
}
