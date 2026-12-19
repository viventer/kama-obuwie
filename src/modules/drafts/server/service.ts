import "server-only";

export {
  cutoutOperation,
  requestCutout,
  restoreCutout,
  retryCutout,
} from "./cutout";
export {
  acceptDescriptions,
  generateDescription,
  runDescriptionAuto,
} from "./descriptionAi";
export {
  advantagesTask,
  ownTask,
  questionsTask,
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
  saveImport,
} from "./imports";
export { findExistingModels, joinModel } from "./join";
export { lockDraft, unlockDraft } from "./lock";
export {
  acceptParametersProposal,
  generateParameters,
  parametersTask,
} from "./parametersAi";
export {
  acceptAiPhoto,
  confirmAiPhoto,
  dismissPhotoError,
  generatePhoto,
  suggestScenes,
} from "./photoAi";
export { createAiPhoto } from "./photos";
export {
  inUseTask,
  sameShotTask,
  scenesTask,
  thumbnailTask,
} from "./photoTasks";
export { closeDraft, publishDraft } from "./publish";
export { createRawPhotosArchive } from "./rawArchive";
export { findSimilarTitles } from "./similarTitles";
export { acceptTitle, generateTitles } from "./titlesAi";
export { titlesTask } from "./titlesTask";
export {
  confirmReplacement,
  confirmUploads,
  startReplacement,
  startUploads,
} from "./uploads";
