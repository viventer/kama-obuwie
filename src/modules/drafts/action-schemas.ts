import { z } from "zod";
import {
  AiPhotoSchema,
  DraftColorSchema,
  DraftIdSchema,
  DraftStageSchema,
  ImportCardSchema,
  PhotoVersionSchema,
  StageChangeSchema,
} from "./schemas";

/** Made by the browser once per opened card or import. */
const windowId = z.uuid();

/** More saves than this do not get lost in a row. */
export const MAX_LOST_SAVES = 20;

/**
 * In every save and every operation that changes `revision`. `saveQueue.ts` fills it in, `saveVerdict` reads it on the
 * server. The answer to a save can get lost after the document was written, so the number alone is not enough.
 */
export const SaveBasisSchema = z.object({
  /** The newest one this window knows. */
  revision: z.number().int(),
  /** The same when the same data is sent again. */
  saveId: z.uuid(),
  /** Saves of this window since its last success whose result nobody knows. */
  lostSaveIds: z.array(z.uuid()).max(MAX_LOST_SAVES),
  windowId,
});
export type SaveBasis = z.infer<typeof SaveBasisSchema>;

/** A draft or an import: both have one lock (spec §2, "Blokada"). */
export const LockSchema = z.object({ id: DraftIdSchema, windowId });
export type Lock = z.infer<typeof LockSchema>;

export const SaveDraftStageSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  change: StageChangeSchema,
});
export type SaveDraftStage = z.infer<typeof SaveDraftStageSchema>;

export const SetStageDoneSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  stage: DraftStageSchema,
  /** False is "Cofnij". */
  done: z.boolean(),
});
export type SetStageDone = z.infer<typeof SetStageDoneSchema>;

export const PostponeColorSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
});
export type PostponeColor = z.infer<typeof PostponeColorSchema>;

/**
 * "Zmień" next to the name of the model: only its colors, brand and code are in Dane podstawowe. The ids of the colors
 * stay, so photos, stock and titles stay too.
 */
export const ChangeIdentitySchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  /** Every color of the draft. */
  colors: z.array(
    DraftColorSchema.pick({
      id: true,
      color: true,
      shade: true,
      additionalColor: true,
    }),
  ),
});
export type ChangeIdentity = z.infer<typeof ChangeIdentitySchema>;

/**
 * "Dołącz jako nowy kolor" in Dane podstawowe. product: this draft becomes a draft with new colors of the product, in
 * place. draft: its colors and photos move to that draft, and this one is deleted.
 */
export const JoinModelSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  target: z.object({
    kind: z.enum(["draft", "product"]),
    id: z.string().min(1),
  }),
});
export type JoinModel = z.infer<typeof JoinModelSchema>;

export const DraftRefSchema = z.object({ draftId: DraftIdSchema });
export const ImportRefSchema = z.object({ importId: DraftIdSchema });

export const SaveImportSchema = SaveBasisSchema.extend({
  importId: DraftIdSchema,
  cards: z.array(ImportCardSchema),
});
export type SaveImport = z.infer<typeof SaveImportSchema>;

export const ApproveImportSchema = SaveBasisSchema.extend({
  importId: DraftIdSchema,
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
  /** Made by the browser. Never an id a version made by the server can have. */
  versionId: z.uuid(),
  contentType: PhotoTypeSchema,
  size,
});
export type StartReplacement = z.infer<typeof StartReplacementSchema>;

export const ConfirmReplacementSchema = StartReplacementSchema.omit({
  size: true,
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

/** "Ponów" and "Przywróć automatyczne wycięcie" of one photo (F1b). */
export const CutoutPhotoSchema = z.object({ photoId: DraftIdSchema });
export type CutoutPhoto = z.infer<typeof CutoutPhotoSchema>;

// ---------- Publication ----------

export const PublishDraftSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  /** Of the background action. Made by the browser once per opened stage, so a double click starts one action. */
  actionId: z.uuid(),
});
export type PublishDraft = z.infer<typeof PublishDraftSchema>;

export const SaveFixSchema = SaveBasisSchema.extend({
  draftId: DraftIdSchema,
  /** A `FixScope`: the only field that may change once an offer exists, or "all". */
  field: z.string().min(1),
  /** Every stage that was changed, each one once. */
  changes: z.array(StageChangeSchema).min(1),
});
export type SaveFix = z.infer<typeof SaveFixSchema>;
