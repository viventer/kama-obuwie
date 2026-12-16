"use client";

import {
  changeIdentityAction,
  getCategoryParametersAction,
  lockDraftAction,
  postponeColorAction,
  publishDraftAction,
  saveDraftStageAction,
  saveFixAction,
  setStageDoneAction,
  unlockDraftAction,
} from "@/modules/drafts/actions";
import type { CardStage } from "@/modules/drafts/schemas";
import type { FixScope } from "@/modules/drafts/stages";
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
  postponeColor: postponeColorAction,
  changeIdentity: changeIdentityAction,
  publishDraft: publishDraftAction,
  lock: lockDraftAction,
  unlock: unlockDraftAction,
  loadParameters: getCategoryParametersAction,
};

export default function LiveDraftCard(props: {
  data: DraftCardData;
  ai: AiState | null;
  initialStage: CardStage;
  only: FixScope | null;
}) {
  return <DraftCard key={props.data.draft.id} {...props} actions={ACTIONS} />;
}
