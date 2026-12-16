/** "Co dalej" and why a model cannot be deleted, from what the list reads: no photos and no sizing tables. */
import { variantName } from "@/modules/drafts/colors";
import { publicationState } from "@/modules/drafts/publicationState";
import { type CardStage, DRAFT_STAGES } from "@/modules/drafts/schemas";
import {
  draftPrices,
  STAGE_LABELS,
  stageStatus,
  stockOf,
} from "@/modules/drafts/stages";
import type { DraftListItem } from "@/modules/drafts/types";
import { publicationProgress } from "../card/summaries";

export function nextStep({ draft, publication }: DraftListItem): {
  stage: CardStage;
  text: string;
  detail?: string;
  isFailure?: true;
} {
  if (publication) {
    const { finished, total, failed } = publicationProgress(publication);
    const publish = { stage: "publish" as const };
    if (publication.action?.state === "running")
      return { ...publish, text: `Publikacja ${finished}/${total}` };
    if (publication.action?.state === "stopped")
      return { ...publish, text: "Publikacja zatrzymana, można ją wznowić" };
    return failed
      ? { ...publish, text: `Nieudane: ${failed} z ${total}`, isFailure: true }
      : { ...publish, text: "Publikacja niepełna" };
  }
  for (const stage of DRAFT_STAGES) {
    const status = stageStatus(draft, stage);
    if (status === "done" || status === "inherited") continue;
    return {
      stage,
      text:
        status === "check"
          ? "sprawdź"
          : status === "started"
            ? "do dokończenia"
            : "do uzupełnienia",
      detail: STAGE_LABELS[stage],
    };
  }
  const publish = { stage: "publish" as const };
  if (draft.waitsForDraft)
    return { ...publish, text: "Czeka na wystawienie modelu" };
  const hasStock = draft.colors.some((color) =>
    Object.values(stockOf(draft, color)).some((pairs) => (pairs ?? 0) > 0),
  );
  if (!hasStock)
    return { ...publish, text: "Wszystkie stany to 0, nie można wystawić" };
  return Object.values(draftPrices(draft)).some((price) => price === null)
    ? { ...publish, text: "Wystawienie: wpisz ceny" }
    : { ...publish, text: "Można wystawiać" };
}

/** Null when the model can be deleted. The server refuses the same. */
export function deleteRefusal(
  { draft, publication, lock }: DraftListItem,
  drafts: DraftListItem[],
): string | null {
  if (lock?.kind === "other") return `${lock.person.name} edytuje ten model`;
  const state = publicationState(publication);
  if (state === "publishing") return "Model się publikuje";
  if (state === "published")
    return "Część ofert już działa, modelu nie można usunąć";
  if (state === "uncertain")
    return "Nie wiadomo, czy oferta powstała. Sprawdź wynik publikacji";
  const waiting = drafts.find(
    (other) => other.draft.waitsForDraft === draft.id,
  );
  return waiting
    ? `Najpierw usuń odłożony kolor ${waiting.draft.colors.map(variantName).join(", ")}, który czeka na ten model`
    : null;
}
