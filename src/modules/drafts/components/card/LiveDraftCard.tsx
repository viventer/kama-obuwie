"use client";

import {
  getCategoryParametersAction,
  lockDraftAction,
  saveDraftStageAction,
  saveFixAction,
  setStageDoneAction,
  unlockDraftAction,
} from "@/modules/drafts/actions";
import type { CardStage } from "@/modules/drafts/schemas";
import type { StageField } from "@/modules/drafts/stages";
import type {
  AiState,
  DraftCardActions,
  DraftCardData,
} from "@/modules/drafts/types";
import DraftCard from "./DraftCard";

const ACTIONS: DraftCardActions = {
  saveStage: saveDraftStageAction,
  setStageDone: setStageDoneAction,
  saveFix: saveFixAction,
  lock: lockDraftAction,
  unlock: unlockDraftAction,
  loadParameters: getCategoryParametersAction,
};

export default function LiveDraftCard(props: {
  data: DraftCardData;
  ai: AiState | null;
  initialStage: CardStage;
  only: StageField | null;
}) {
  return <DraftCard key={props.data.draft.id} {...props} actions={ACTIONS} />;
}
