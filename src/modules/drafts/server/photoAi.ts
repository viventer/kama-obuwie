import "server-only";

import { ensureAiMetadata, hasAiMetadata } from "@/lib/aiImageMetadata";
import {
  dismissError,
  getProposalVersion,
  markProposalAccepted,
  requestProposal,
} from "@/server/ai/service";
import type { RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError, logError } from "@/server/errors";
import { adminStorage } from "@/server/firebase";
import type { PhotoType } from "../action-schemas";
import {
  type AcceptAiPhotoInput,
  aiPhotoId,
  type DismissPhotoErrorInput,
  type GeneratePhotoInput,
  PhotoProposalOutputSchema,
  type PhotoRequest,
  photoSubjectKey,
  type SuggestScenesInput,
  scenesSubjectKey,
} from "../photoProposal";
import type {
  DraftColor,
  DraftPhotoWithId,
  ProductDraftWithId,
} from "../schemas";
import type { DraftPhotoView } from "../types";
import { requireLock } from "./lock";
import { createAiPhoto } from "./photos";
import {
  inUseTask,
  sameShotTask,
  scenesTask,
  thumbnailTask,
} from "./photoTasks";
import { requireNotPublished } from "./publicationRefusal";
import { usedPathOf, versionPathOf, withUrls } from "./storage";
import { readDraft, readPhotos } from "./store";

/*
 * F5 on the server (spec §3, §5; implementation.md §6).
 *
 * Every function: `authorize` → the lock of the person (`requireLock`) → the fresh draft and its color → refuses once the
 * model is published or being published (`requireNotPublished`). Paths of files come only from the saved draft.
 */

/** The only version of an accepted photo, so a repeated accept writes the same file. */
const VERSION_ID = "ai";

const UNUSABLE_PHOTO =
  "Wybierz gotowe zdjęcia tego koloru. Zdjęć z AI nie można użyć.";
const UNUSABLE_BASE =
  "Nie ma już zdjęcia do tego samego ujęcia. Odśwież stronę i wygeneruj od nowa.";
const PHOTO_GONE =
  "Usunięto zdjęcie, z którego powstała ta wersja. Zaznacz zdjęcia i wygeneruj od nowa.";

/** Takes or extends the lock, so it goes before the read. */
async function readColor(
  actor: Actor,
  draftId: string,
  colorId: string,
): Promise<{ draft: ProductDraftWithId; color: DraftColor }> {
  await requireLock(actor, draftId);
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  const color = draft.colors.find(({ id }) => id === colorId);
  if (!color) throw new AppError("INVALID", "Tego koloru nie ma już w modelu.");
  await requireNotPublished(draft, "INVALID");
  return { draft, color };
}

/**
 * The used version: a cutout, or a replaced file, which the browser made a 1280 px JPEG (`prepareReplacement`). A raw
 * file can have 30 MB, so its preview goes instead.
 */
const inputPathOf = (photo: DraftPhotoWithId): string =>
  (photo.versionId ? usedPathOf(photo) : undefined) ?? photo.thumbPath;

/** The chosen photos, only when each of this color is ready and not made by AI (K2). */
async function shoePhotos(
  color: DraftColor,
  photoIds: string[],
  refusal: string,
): Promise<DraftPhotoWithId[]> {
  const photos = await readPhotos(photoIds);
  return photoIds.map((id) => {
    const photo = photos.get(id);
    if (!color.photoIds.includes(id) || photo?.state !== "ready" || photo.ai)
      throw new AppError("INVALID", refusal);
    return photo;
  });
}

/** The photo "To samo ujęcie" starts from: an accepted photo in use of another color of this draft (K6). */
async function basePhoto(
  draft: ProductDraftWithId,
  colorId: string,
  photoId: string,
  refusal: string,
) {
  const photo = (await readPhotos([photoId])).get(photoId);
  const isOfAnotherColor = draft.colors.some(
    ({ id, photoIds }) => id !== colorId && photoIds.includes(photoId),
  );
  if (!isOfAnotherColor || photo?.state !== "ready" || photo.ai?.kind !== "use")
    throw new AppError("INVALID", refusal);
  // The preview: a ready file uploaded outside the panel can be 30 MB. For a photo of F5 it is the file itself.
  return { path: photo.thumbPath, format: photo.ai.format };
}

/** What the version that is corrected was made from. */
async function savedRequest(
  actor: Actor,
  subjectKey: string,
  n: number,
): Promise<PhotoRequest> {
  const { output } = await getProposalVersion(actor, subjectKey, n);
  const saved = PhotoProposalOutputSchema.safeParse(output);
  if (!saved.success)
    throw new AppError(
      "INVALID",
      "Tej wersji nie da się poprawić. Wygeneruj zdjęcie od nowa.",
    );
  return saved.data;
}

/**
 * "Generuj", "Generuj ponownie" and "Popraw" of one kind of one color. Only chosen photos of this color, ready and not
 * made by AI (K2). At `fix` the data and the task come from `output` of the corrected version, not from `request`
 * (K7), and a photo that is gone refuses. With `basePhotoId` the task is `F5.sameShot`, its format the one of the base
 * (K6). Changes no draft (K8).
 */
export async function generatePhoto(
  actor: Actor,
  { draftId, colorId, kind, request, fix }: GeneratePhotoInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const { draft, color } = await readColor(actor, draftId, colorId);
  const subjectKey = photoSubjectKey(draftId, colorId, kind);
  const asked = fix
    ? await savedRequest(actor, subjectKey, fix.basedOn)
    : request;
  if (asked.basePhotoId && kind === "thumb")
    throw new AppError(
      "INVALID",
      "Miniaturka nie korzysta ze zdjęcia innego koloru.",
    );

  const base = asked.basePhotoId
    ? await basePhoto(
        draft,
        colorId,
        asked.basePhotoId,
        fix ? PHOTO_GONE : UNUSABLE_BASE,
      )
    : null;
  const photoIds = [...new Set(asked.photoIds)];
  const shoes = await shoePhotos(
    color,
    photoIds,
    fix ? PHOTO_GONE : UNUSABLE_PHOTO,
  );
  const scene = kind === "use" && !base ? asked.scene : "";
  if (kind === "use" && !base && !scene)
    throw new AppError("INVALID", "Opisz scenę.");

  const paths = shoes.map(inputPathOf);
  const task = base
    ? sameShotTask
    : kind === "thumb"
      ? thumbnailTask
      : inUseTask;
  return requestProposal(
    actor,
    task,
    subjectKey,
    {
      request: {
        ...asked,
        photoIds,
        scene,
        format: base?.format ?? (kind === "thumb" ? "square" : asked.format),
      },
      images: base ? [base.path, ...paths] : paths,
      baseImage: base?.path ?? null,
    },
    fix,
  );
}

const todayFormat = new Intl.DateTimeFormat("pl-PL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Warsaw",
});

/**
 * "Zaproponuj sceny": `F5.scenes` with the shoe, previews of the chosen photos and today's date (the season of a shoe
 * worn all year), the key of the whole draft. A correction takes the shoe and photos chosen now.
 */
export async function suggestScenes(
  actor: Actor,
  { draftId, colorId, photoIds, shoe, fix }: SuggestScenesInput,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const { color } = await readColor(actor, draftId, colorId);
  const shoes = await shoePhotos(color, [...new Set(photoIds)], UNUSABLE_PHOTO);
  return requestProposal(
    actor,
    scenesTask,
    scenesSubjectKey(draftId),
    {
      shoe,
      images: shoes.map(({ thumbPath }) => thumbPath),
      today: todayFormat.format(new Date()),
    },
    fix,
  );
}

/** By the first bytes, because the model may send another type than asked. */
function typeOf(bytes: Buffer): PhotoType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.toString("latin1", 1, 4) === "PNG") return "image/png";
  if (
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

/** The version and the id of its accepted photo, the same as the card works out. */
async function acceptedVersion(
  actor: Actor,
  { draftId, colorId, kind, n }: AcceptAiPhotoInput,
) {
  const subjectKey = photoSubjectKey(draftId, colorId, kind);
  const version = await getProposalVersion(actor, subjectKey, n);
  const photoId = aiPhotoId(subjectKey, {
    n,
    createdAt: version.createdAt ?? "",
  });
  return { subjectKey, version, photoId };
}

/**
 * Makes the accepted photo: copies the image of version `n` to `drafts/` (no `makePublic`), adds the metadata of AI
 * when it lacks them and calls `createAiPhoto` with `aiPhotoId`. Repeatable (K10). Does not change `photoIds` and does
 * not mark the proposal. Refuses when the photo is already in another color. Returns the photo for `updatePhotos`.
 */
export async function acceptAiPhoto(
  actor: Actor,
  input: AcceptAiPhotoInput,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  const { draftId, colorId, kind } = input;
  const { draft } = await readColor(actor, draftId, colorId);
  const { version, photoId } = await acceptedVersion(actor, input);
  if (
    draft.colors.some(
      ({ id, photoIds }) => id !== colorId && photoIds.includes(photoId),
    )
  )
    throw new AppError("INVALID", "To zdjęcie jest już w innym kolorze.");

  const existing = (await readPhotos([photoId])).get(photoId);
  // Moved with its color to another draft: not this one's any more.
  if (existing && existing.draftId !== draftId)
    throw new AppError("INVALID", "To miejsce zajmuje już inne zdjęcie.");
  if (existing?.state === "ready") return withUrls(existing);

  const saved = PhotoProposalOutputSchema.safeParse(version.output);
  const unusable = () =>
    new AppError(
      "INVALID",
      "Tej wersji nie da się przyjąć. Wygeneruj zdjęcie od nowa.",
    );
  if (!saved.success || !version.imagePath) throw unusable();

  const [original] = await adminStorage
    .bucket()
    .file(version.imagePath)
    .download();
  const type = typeOf(original);
  if (!type) throw unusable();
  const bytes = ensureAiMetadata(original);
  if (!hasAiMetadata(bytes))
    logError(
      "drafts.aiPhotoWithoutMark",
      new Error(`No AI metadata in ${type}`),
      photoId,
    );

  const path = versionPathOf(photoId, VERSION_ID, type);
  await adminStorage
    .bucket()
    .file(path)
    .save(Buffer.from(bytes), { metadata: { contentType: type } });
  const name = kind === "thumb" ? "ai-miniaturka" : "ai-w-uzyciu";
  return createAiPhoto(actor, {
    id: photoId,
    draftId,
    fileName: `${name}${path.slice(path.lastIndexOf("."))}`,
    thumbPath: path,
    version: { id: VERSION_ID, path, kind: "ai" },
    ai: { kind, format: kind === "thumb" ? "square" : saved.data.format },
  });
}

/** After the card saved `photoIds`: checks that the photo is in the color, then `markProposalAccepted` (`edited: false`). */
export async function confirmAiPhoto(
  actor: Actor,
  input: AcceptAiPhotoInput,
): Promise<void> {
  authorize(actor, "panel.access");
  const { color } = await readColor(actor, input.draftId, input.colorId);
  const { subjectKey, photoId } = await acceptedVersion(actor, input);
  if (!color.photoIds.includes(photoId))
    throw new AppError(
      "INVALID",
      "Zdjęcia nie ma w tym kolorze. Zaakceptuj je jeszcze raz.",
    );
  await markProposalAccepted(actor, subjectKey, input.n, { edited: false });
}

/** "Anuluj" on the tile "Nie udało się": the field shows what it had before the failed generation (`dismissError`). */
export async function dismissPhotoError(
  actor: Actor,
  { draftId, colorId, kind }: DismissPhotoErrorInput,
): Promise<void> {
  authorize(actor, "panel.access");
  await readColor(actor, draftId, colorId);
  await dismissError(actor, photoSubjectKey(draftId, colorId, kind));
}
