import "server-only";

export {
  cutoutOperation,
  requestCutout,
  restoreCutout,
  retryCutout,
} from "./cutout";
export { acceptDescriptions, generateDescription } from "./descriptionAi";
export {
  advantagesTask,
  ownTask,
  rewriteTask,
  salesTask,
  specificationTask,
} from "./descriptionTasks";
export {
  changeIdentity,
  deleteDraft,
  postponeColor,
  saveDraftStage,
  setStageDone,
} from "./drafts";
export { discardFix, saveFix } from "./fix";
export {
  approveImport,
  createImport,
  deleteImport,
  findExistingModels,
  saveImport,
} from "./imports";
export { lockDraft, unlockDraft } from "./lock";
export {
  acceptParametersProposal,
  generateParameters,
  parametersTask,
} from "./parametersAi";
export { createAiPhoto } from "./photos";
export { closeDraft, publishDraft } from "./publish";
export { createRawPhotosArchive } from "./rawArchive";
export { acceptTitle, generateTitles } from "./titlesAi";
export { titlesTask } from "./titlesTask";
export {
  confirmReplacement,
  confirmUploads,
  startReplacement,
  startUploads,
} from "./uploads";
