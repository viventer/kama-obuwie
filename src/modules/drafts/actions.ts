"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createAction } from "@/server/action";
import { ProposalFixSchema } from "@/server/ai/schemas";
import {
  ApproveImportSchema,
  ChangeIdentitySchema,
  ConfirmReplacementSchema,
  ConfirmUploadsSchema,
  CutoutPhotoSchema,
  DraftRefSchema,
  FindExistingModelsSchema,
  ImportRefSchema,
  JoinModelSchema,
  LockSchema,
  PostponeColorSchema,
  PublishDraftSchema,
  SaveDraftStageSchema,
  SaveFixSchema,
  SaveImportSchema,
  SetStageDoneSchema,
  StartReplacementSchema,
  StartUploadsSchema,
} from "./action-schemas";
import {
  AcceptDescriptionsSchema,
  DescriptionAutoSchema,
  GenerateDescriptionSchema,
} from "./descriptionProposal";
import {
  AcceptAiPhotoSchema,
  DismissPhotoErrorSchema,
  GeneratePhotoSchema,
  SuggestScenesSchema,
} from "./photoProposal";
import { getCategoryParameters, getDraftDescriptions } from "./server/queries";
import {
  acceptAiPhoto,
  acceptDescriptions,
  acceptParametersProposal,
  acceptTitle,
  approveImport,
  changeIdentity,
  confirmAiPhoto,
  confirmReplacement,
  confirmUploads,
  createImport,
  createRawPhotosArchive,
  deleteDraft,
  deleteImport,
  discardFix,
  dismissPhotoError,
  findExistingModels,
  findSimilarTitles,
  generateDescription,
  generateParameters,
  generatePhoto,
  generateTitles,
  joinModel,
  lockDraft,
  postponeColor,
  publishDraft,
  restoreCutout,
  retryCutout,
  runDescriptionAuto,
  saveDraftStage,
  saveFix,
  saveImport,
  setStageDone,
  startReplacement,
  startUploads,
  suggestScenes,
  unlockDraft,
} from "./server/service";
import { FindSimilarTitlesSchema } from "./similarTitles";
import { AcceptTitleSchema, GenerateTitlesSchema } from "./titlesProposal";

// Autosaves, the lock and uploads do not refresh the page: they run while somebody types, and the card keeps its own
// state (`useDraftCard`). The card refreshes the router once, when it closes.

export const lockDraftAction = createAction(
  "drafts.lock",
  LockSchema,
  lockDraft,
);

export const unlockDraftAction = createAction(
  "drafts.unlock",
  LockSchema,
  unlockDraft,
);

// ---------- Import ----------

export const createImportAction = createAction(
  "drafts.createImport",
  z.void(),
  (actor) => createImport(actor),
);

export const saveImportAction = createAction(
  "drafts.saveImport",
  SaveImportSchema,
  saveImport,
);

export const approveImportAction = createAction(
  "drafts.approveImport",
  ApproveImportSchema,
  async (actor, input) => {
    const result = await approveImport(actor, input);
    refresh();
    return result;
  },
);

export const deleteImportAction = createAction(
  "drafts.deleteImport",
  ImportRefSchema,
  async (actor, input) => {
    await deleteImport(actor, input);
    refresh();
  },
);

/** Only reads. Dane podstawowe asks while the brand and the code are typed. */
export const findExistingModelsAction = createAction(
  "drafts.findExistingModels",
  FindExistingModelsSchema,
  findExistingModels,
);

// ---------- Photos ----------

export const startUploadsAction = createAction(
  "drafts.startUploads",
  StartUploadsSchema,
  startUploads,
);

export const confirmUploadsAction = createAction(
  "drafts.confirmUploads",
  ConfirmUploadsSchema,
  confirmUploads,
);

export const startReplacementAction = createAction(
  "drafts.startReplacement",
  StartReplacementSchema,
  startReplacement,
);

export const confirmReplacementAction = createAction(
  "drafts.confirmReplacement",
  ConfirmReplacementSchema,
  confirmReplacement,
);

export const retryCutoutAction = createAction(
  "drafts.retryCutout",
  CutoutPhotoSchema,
  retryCutout,
);

export const restoreCutoutAction = createAction(
  "drafts.restoreCutout",
  CutoutPhotoSchema,
  restoreCutout,
);

/** Only reads the draft. The ZIP stays in a temporary folder for an hour. */
export const createRawPhotosArchiveAction = createAction(
  "drafts.rawPhotosArchive",
  DraftRefSchema,
  createRawPhotosArchive,
);

// ---------- Draft ----------

export const saveDraftStageAction = createAction(
  "drafts.saveStage",
  SaveDraftStageSchema,
  saveDraftStage,
);

export const setStageDoneAction = createAction(
  "drafts.setStageDone",
  SetStageDoneSchema,
  setStageDone,
);

/** Only reads. The stage Parametry asks again when the category changes. */
export const getCategoryParametersAction = createAction(
  "drafts.getCategoryParameters",
  z.object({ categoryId: z.string().min(1) }),
  getCategoryParameters,
);

/** Only reads. The window of the import of a description asks when it opens. */
export const getDraftDescriptionsAction = createAction(
  "drafts.getDraftDescriptions",
  DraftRefSchema,
  getDraftDescriptions,
);

export const postponeColorAction = createAction(
  "drafts.postponeColor",
  PostponeColorSchema,
  async (actor, input) => {
    const result = await postponeColor(actor, input);
    refresh();
    return result;
  },
);

export const changeIdentityAction = createAction(
  "drafts.changeIdentity",
  ChangeIdentitySchema,
  async (actor, input) => {
    const result = await changeIdentity(actor, input);
    refresh();
    return result;
  },
);

export const joinModelAction = createAction(
  "drafts.joinModel",
  JoinModelSchema,
  async (actor, input) => {
    const result = await joinModel(actor, input);
    refresh();
    return result;
  },
);

export const deleteDraftAction = createAction(
  "drafts.delete",
  DraftRefSchema,
  async (actor, input) => {
    await deleteDraft(actor, input);
    refresh();
  },
);

/** Titles of similar models to copy (F3 spec §3a). Reads only. */
export const findSimilarTitlesAction = createAction(
  "drafts.findSimilarTitles",
  FindSimilarTitlesSchema,
  findSimilarTitles,
);

// ---------- AI ----------

export const generateTitlesAction = createAction(
  "drafts.generateTitles",
  GenerateTitlesSchema,
  generateTitles,
);

export const acceptTitleAction = createAction(
  "drafts.acceptTitle",
  AcceptTitleSchema,
  acceptTitle,
);

// F5. Accepting ends with `confirmAiPhoto`, after the card saved `photoIds`: that one refreshes.

export const generatePhotoAction = createAction(
  "drafts.generatePhoto",
  GeneratePhotoSchema,
  generatePhoto,
);

export const suggestScenesAction = createAction(
  "drafts.suggestScenes",
  SuggestScenesSchema,
  suggestScenes,
);

export const acceptAiPhotoAction = createAction(
  "drafts.acceptAiPhoto",
  AcceptAiPhotoSchema,
  acceptAiPhoto,
);

export const confirmAiPhotoAction = createAction(
  "drafts.confirmAiPhoto",
  AcceptAiPhotoSchema,
  async (actor, input) => {
    await confirmAiPhoto(actor, input);
    refresh();
  },
);

export const dismissPhotoErrorAction = createAction(
  "drafts.dismissPhotoError",
  DismissPhotoErrorSchema,
  dismissPhotoError,
);

// ---------- Publication ----------

export const publishDraftAction = createAction(
  "drafts.publish",
  PublishDraftSchema,
  async (actor, input) => {
    const result = await publishDraft(actor, input);
    refresh();
    return result;
  },
);

export const discardFixAction = createAction(
  "drafts.discardFix",
  LockSchema,
  discardFix,
);

export const saveFixAction = createAction(
  "drafts.saveFix",
  SaveFixSchema,
  async (actor, input) => {
    const result = await saveFix(actor, input);
    refresh();
    return result;
  },
);

// ---------- AI: Parametry (F2) ----------

export const generateParametersAction = createAction(
  "drafts.generateParameters",
  DraftRefSchema.extend({
    categoryId: z.string().min(1),
    fix: ProposalFixSchema.optional(),
  }),
  generateParameters,
);

/** Changes only the mark of the proposal. The card reads it again with `refresh` of `useAiProposal`. */
export const acceptParametersProposalAction = createAction(
  "drafts.acceptParametersProposal",
  DraftRefSchema.extend({
    categoryId: z.string().min(1),
    n: z.number().int().positive(),
  }),
  acceptParametersProposal,
);

// ---------- AI: Opis (F4) ----------

export const generateDescriptionAction = createAction(
  "drafts.generateDescription",
  GenerateDescriptionSchema,
  generateDescription,
);

/** The automat of Opis: the questions and the texts that nobody asked for yet. Safe to repeat (spec §3). */
export const runDescriptionAutoAction = createAction(
  "drafts.runDescriptionAuto",
  DescriptionAutoSchema,
  runDescriptionAuto,
);

/** Changes only the marks of the proposals. The texts are saved by the autosave of the stage before it. */
export const acceptDescriptionsAction = createAction(
  "drafts.acceptDescriptions",
  AcceptDescriptionsSchema,
  acceptDescriptions,
);
