import { z } from "zod";
import {
  AiPhotoSchema,
  DraftIdSchema,
  DraftStageSchema,
  ImportCardSchema,
  PhotoVersionSchema,
  StageChangeSchema,
} from "./schemas";

// Inputs of the actions. `revision` is the newest one this window knows: a save made on an older one is refused.

const revision = z.number().int();

/** A draft or an import: both have one lock (spec §2, "Blokada"). */
export const LockSchema = z.object({ id: DraftIdSchema });

export const SaveDraftStageSchema = z.object({
  draftId: DraftIdSchema,
  revision,
  change: StageChangeSchema,
});
export type SaveDraftStage = z.infer<typeof SaveDraftStageSchema>;

export const SetStageDoneSchema = z.object({
  draftId: DraftIdSchema,
  revision,
  stage: DraftStageSchema,
  /** False is "Cofnij". */
  done: z.boolean(),
});
export type SetStageDone = z.infer<typeof SetStageDoneSchema>;

export const PostponeColorSchema = z.object({
  draftId: DraftIdSchema,
  revision,
  colorId: DraftIdSchema,
});
export type PostponeColor = z.infer<typeof PostponeColorSchema>;

export const DraftRefSchema = z.object({ draftId: DraftIdSchema });
export const ImportRefSchema = z.object({ importId: DraftIdSchema });

export const SaveImportSchema = z.object({
  importId: DraftIdSchema,
  revision,
  cards: z.array(ImportCardSchema),
});
export type SaveImport = z.infer<typeof SaveImportSchema>;

export const ApproveImportSchema = z.object({
  importId: DraftIdSchema,
  revision,
  /** Ids of the cards to approve. The server reads their content from the saved import. */
  cardIds: z.array(DraftIdSchema).min(1),
});
export type ApproveImport = z.infer<typeof ApproveImportSchema>;

export const FindExistingModelsSchema = z.object({
  brand: z.string().max(32),
  manufacturerCode: z.string().max(32),
});

// ---------- Files ----------

export const MAX_PHOTO_BYTES = 30 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PhotoTypeSchema = z.enum(PHOTO_TYPES);
export type PhotoType = z.infer<typeof PhotoTypeSchema>;

/** Where a photo belongs: an import that is being arranged, or a color of a draft. */
export const PhotoOwnerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("import"), importId: DraftIdSchema }),
  z.object({ kind: z.literal("draft"), draftId: DraftIdSchema }),
]);
export type PhotoOwner = z.infer<typeof PhotoOwnerSchema>;

const size = z.number().int().positive().max(MAX_PHOTO_BYTES);

export const StartUploadsSchema = z.object({
  owner: PhotoOwnerSchema,
  photos: z
    .array(
      z.object({
        /** Made by the browser, so a repeated request makes no second photo. */
        id: DraftIdSchema,
        fileName: z.string().min(1).max(200),
        takenAt: z.iso.datetime(),
        contentType: PhotoTypeSchema,
        size,
        /** "Wgraj gotowe": the file is used as it is and never goes to F1b. */
        ai: AiPhotoSchema.optional(),
      }),
    )
    .min(1)
    .max(100),
});
export type StartUploads = z.infer<typeof StartUploadsSchema>;

export const ConfirmUploadsSchema = z.object({
  photoIds: z.array(DraftIdSchema).min(1).max(100),
});

/** "Podmień plikiem": a new version of a photo. */
export const StartReplacementSchema = z.object({
  photoId: DraftIdSchema,
  versionId: DraftIdSchema,
  contentType: PhotoTypeSchema,
  size,
});
export type StartReplacement = z.infer<typeof StartReplacementSchema>;

export const ConfirmReplacementSchema = StartReplacementSchema.pick({
  photoId: true,
  versionId: true,
});
export type ConfirmReplacement = z.infer<typeof ConfirmReplacementSchema>;

/** Input of `createAiPhoto`, called by the upload of a ready file and by F5. */
export const CreateAiPhotoSchema = z.object({
  id: DraftIdSchema,
  draftId: DraftIdSchema,
  fileName: z.string().min(1),
  thumbPath: z.string().min(1),
  version: PhotoVersionSchema.extend({ kind: z.literal("ai") }),
  ai: AiPhotoSchema,
});
export type CreateAiPhoto = z.infer<typeof CreateAiPhotoSchema>;

// ---------- Publication ----------

export const PublishDraftSchema = z.object({
  draftId: DraftIdSchema,
  revision,
  /** Of the background action. Made by the browser once per opened stage, so a double click starts one action. */
  actionId: z.uuid(),
});
export type PublishDraft = z.infer<typeof PublishDraftSchema>;

export const SaveFixSchema = z.object({
  draftId: DraftIdSchema,
  revision,
  /** A `StageField`: the only field that may change once an offer exists. */
  field: z.string().min(1),
  change: StageChangeSchema,
});
export type SaveFix = z.infer<typeof SaveFixSchema>;
