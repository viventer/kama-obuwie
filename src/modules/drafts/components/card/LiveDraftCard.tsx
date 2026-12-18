"use client";

import { putSizingTableAction } from "@/modules/catalog/actions";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import {
  changeIdentityAction,
  discardFixAction,
  findExistingModelsAction,
  findSimilarTitlesAction,
  getCategoryParametersAction,
  joinModelAction,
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
  DraftListItem,
} from "@/modules/drafts/types";
import { type CardServices, CardServicesContext } from "./cardServices";
import DraftCard from "./DraftCard";

const ACTIONS: DraftCardActions = {
  saveStage: saveDraftStageAction,
  setStageDone: setStageDoneAction,
  saveFix: saveFixAction,
  discardFix: discardFixAction,
  postponeColor: postponeColorAction,
  changeIdentity: changeIdentityAction,
  joinModel: joinModelAction,
  findExistingModels: findExistingModelsAction,
  publishDraft: publishDraftAction,
  lock: lockDraftAction,
  unlock: unlockDraftAction,
  loadParameters: getCategoryParametersAction,
  findSimilarTitles: findSimilarTitlesAction,
};

const SERVICES: CardServices = {
  findExisting: findExistingModelsAction,
  putSizingTable: putSizingTableAction,
};

export default function LiveDraftCard(props: {
  data: DraftCardData;
  ai: AiState | null;
  initialStage: CardStage;
  only: FixScope | null;
  models: DraftListItem[];
  colors: AllegroShoeColors | null;
}) {
  return (
    <CardServicesContext value={SERVICES}>
      {/* "Popraw" and the way back start from the saved draft. */}
      <DraftCard
        key={`${props.data.draft.id} ${props.only ?? ""}`}
        {...props}
        actions={ACTIONS}
      />
    </CardServicesContext>
  );
}
