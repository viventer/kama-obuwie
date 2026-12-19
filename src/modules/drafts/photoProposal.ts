import { z } from "zod";
import { ProposalFixSchema } from "@/server/ai/schemas";
import {
  type AiPhoto,
  type DraftColor,
  DraftIdSchema,
  type DraftPhoto,
} from "./schemas";

/**
 * The rules of AI photos (F5 spec §3 and §5), shared by the tasks, the server and the card. The browser sends only ids
 * and texts: the server reads the files and the photos of the color from the saved draft.
 */

export const PhotoKindSchema = z.enum(["thumb", "use"]);
export type PhotoKind = z.output<typeof PhotoKindSchema>;
export const PhotoFormatSchema = z.enum(["square", "portrait"]);
export type PhotoFormat = z.output<typeof PhotoFormatSchema>;

/** Sides divisible by 16 (spec §2). */
export const PHOTO_SIZES = {
  square: "1280x1280",
  portrait: "1280x1920",
} as const satisfies Record<PhotoFormat, `${number}x${number}`>;

/**
 * The price next to "Generuj" (spec §4). The same number as `typicalPerImage` of the model `photos` in
 * `src/server/ai/models.ts`, which the browser cannot import: a unit test keeps both equal.
 */
export const PHOTO_PRICE_USD = 0.11;

/** The window of one kind. At "fix" the server takes the data of the saved version, not these. */
export const PhotoRequestSchema = z.object({
  photoIds: z.array(DraftIdSchema).min(1).max(4),
  shoe: z.string().trim().min(1).max(200),
  /** "" for a thumbnail and for the same shot. */
  scene: z.string().trim().max(500),
  /** A thumbnail is always "square". */
  format: PhotoFormatSchema,
  /** The same shot: an accepted photo in use of another color. */
  basePhotoId: DraftIdSchema.nullable(),
});
export type PhotoRequest = z.output<typeof PhotoRequestSchema>;

/** Built only on the server, waits in Redis as JSON. Storage paths, the base first (spec §7). */
export type PhotoInput = {
  request: PhotoRequest;
  images: string[];
  baseImage: string | null;
};

/** `F5.scenes`: the shoe, previews of the chosen photos and today's date in Warsaw, e.g. "18 grudnia 2026". */
export type ScenesInput = { shoe: string; images: string[]; today: string };

export const ScenesAnswerSchema = z.object({
  scenes: z.array(z.string().max(200)).min(2).max(3),
  /** The position on the list. `check` of the task refuses a position that is not there. */
  recommended: z.number().int(),
});
export type ScenesAnswer = z.output<typeof ScenesAnswerSchema>;

/** `output` of a saved version of a photo: its request. Old or broken ones read as null. */
export const PhotoProposalOutputSchema = PhotoRequestSchema;

export const GeneratePhotoSchema = z.object({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
  kind: PhotoKindSchema,
  request: PhotoRequestSchema,
  fix: ProposalFixSchema.optional(),
});
export type GeneratePhotoInput = z.output<typeof GeneratePhotoSchema>;

export const SuggestScenesSchema = z.object({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
  photoIds: z.array(DraftIdSchema).min(1).max(4),
  shoe: z.string().trim().min(1).max(200),
  fix: ProposalFixSchema.optional(),
});
export type SuggestScenesInput = z.output<typeof SuggestScenesSchema>;

/** "Akceptuj" in two steps: `acceptAiPhoto` makes the photo, the card saves `photoIds`, `confirmAiPhoto` marks it. */
export const AcceptAiPhotoSchema = z.object({
  draftId: DraftIdSchema,
  colorId: DraftIdSchema,
  kind: PhotoKindSchema,
  n: z.number().int().positive(),
});
export type AcceptAiPhotoInput = z.output<typeof AcceptAiPhotoSchema>;

/** "Anuluj" on the tile "Nie udało się". */
export const DismissPhotoErrorSchema = AcceptAiPhotoSchema.omit({ n: true });
export type DismissPhotoErrorInput = z.output<typeof DismissPhotoErrorSchema>;

// ---------- Keys and ids ----------

/** `aiProposals/draft_{draftId}_photo_{colorId}_{thumb|use}` (spec §5). */
export const photoSubjectKey = (
  draftId: string,
  colorId: string,
  kind: PhotoKind,
): string => `draft_${draftId}_photo_${colorId}_${kind}`;

/** The scenes are shared by the colors of a draft. */
export const scenesSubjectKey = (draftId: string): string =>
  `draft_${draftId}_scenes`;

/** FNV-1a, 32 bits, in base 36. Not for security: it only shortens the key into an id of a document. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/**
 * The id of the accepted photo of version `n`. The browser and the server work it out alike, so a second click makes
 * no second photo. `createdAt` tells versions apart after their numbers start again (30 days). Fits `DraftIdSchema`.
 */
export function aiPhotoId(
  subjectKey: string,
  { n, createdAt }: { n: number; createdAt: string },
): string {
  const time = Date.parse(createdAt);
  return `ai-${shortHash(subjectKey)}-${shortHash(`${subjectKey}/${n}/${createdAt}`)}-${n}-${Number.isNaN(time) ? 0 : time.toString(36)}`;
}

// ---------- The card ----------

/**
 * The new `photoIds` with `photoId`: in the place of the photo of the same kind made by AI, else a thumbnail first and a
 * photo in use last. Unchanged when it is there already.
 */
export function placeAiPhoto(
  color: Pick<DraftColor, "photoIds">,
  photos: Record<string, Pick<DraftPhoto, "ai"> | undefined>,
  photoId: string,
  kind: PhotoKind,
): string[] {
  const { photoIds } = color;
  if (photoIds.includes(photoId)) return photoIds;
  const previous = photoIds.findIndex(
    (id) => photos[id]?.ai?.kind === kind && id !== photoId,
  );
  if (previous >= 0)
    return photoIds.map((id, index) => (index === previous ? photoId : id));
  return kind === "thumb" ? [photoId, ...photoIds] : [...photoIds, photoId];
}

/** "śniegowce damskie, EU 36–41", or "" while neither is known. */
export function defaultShoeText({
  category,
  sizes,
}: {
  /** `getCategoryDisplayName` of the chosen category. */
  category: string | null;
  /** Of the chosen sizing table, in its order. */
  sizes: string[];
}): string {
  const range =
    sizes.length === 0
      ? ""
      : sizes.length === 1
        ? `EU ${sizes[0]}`
        : `EU ${sizes[0]}–${sizes.at(-1)}`;
  return [category ?? "", range].filter(Boolean).join(", ").slice(0, 200);
}

/** The photo in use of another color that "To samo ujęcie" takes: of the first such color of the card. */
export function sameShotBase(
  colors: Pick<DraftColor, "id" | "photoIds">[],
  photos: Record<string, Pick<DraftPhoto, "ai" | "state"> | undefined>,
  colorId: string,
): { colorId: string; photoId: string; format: AiPhoto["format"] } | null {
  for (const color of colors) {
    if (color.id === colorId) continue;
    for (const id of color.photoIds) {
      const ai = photos[id]?.ai;
      if (ai?.kind === "use")
        return { colorId: color.id, photoId: id, format: ai.format };
    }
  }
  return null;
}
