import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type {
  ConfirmReplacement,
  PhotoOwner,
  StartReplacement,
  StartUploads,
} from "../action-schemas";
import type { DraftPhoto, DraftPhotoWithId } from "../schemas";
import type { DraftPhotoView, PhotoUpload, UploadTarget } from "../types";
import { requestCutout, settleCutout } from "./cutout";
import { preparePhotoChange } from "./documents";
import { requireLock } from "./lock";
import { addPhotoVersion, createAiPhoto } from "./photos";
import {
  createUploadTarget,
  deletePhotoFiles,
  fileExists,
  rawPathOf,
  thumbPathOf,
  usedPathOf,
  versionPathOf,
  withUrls,
} from "./storage";
import {
  draftPhotos,
  newPhotoDocument,
  readDraft,
  readImport,
  readPhotos,
} from "./store";

/*
 * Files go from the browser straight to Storage: start (documents and signed addresses), PUT, confirm. Every function
 * needs the lock of the import or the draft. Addresses live 15 minutes; a repeated start gives new ones.
 */

/** The version of a ready AI file. Not a UUID, so no "Podmień plikiem" can take its id. */
const AI_VERSION_ID = "upload";

const ownerOf = (photo: DraftPhotoWithId): string => {
  const id = photo.draftId ?? photo.importId;
  if (!id) throw new Error(`Photo ${photo.id} has no owner`);
  return id;
};

/** A photo of an approved model keeps its `importId`, but it is not part of the import any more. */
const belongsTo = (photo: DraftPhotoWithId, owner: PhotoOwner): boolean =>
  owner.kind === "import"
    ? photo.importId === owner.importId && !photo.draftId
    : photo.draftId === owner.draftId;

/**
 * Makes "uploading" photos, in the order given. Repeatable: a photo with the same id keeps its document, and one that
 * was confirmed needs no file. For an AI photo `file` is its version, else the raw file.
 */
export async function startUploads(
  actor: Actor,
  { owner, photos }: StartUploads,
): Promise<PhotoUpload[]> {
  authorize(actor, "panel.access");
  const ownerId = owner.kind === "import" ? owner.importId : owner.draftId;
  await requireLock(actor, ownerId);
  const found =
    owner.kind === "import"
      ? await readImport(ownerId)
      : await readDraft(ownerId);
  if (!found)
    throw new AppError(
      "NOT_FOUND",
      owner.kind === "import"
        ? "Tego importu już nie ma."
        : "Tej wersji roboczej już nie ma.",
    );
  if (owner.kind === "import" && photos.some(({ ai }) => ai))
    throw new AppError(
      "INVALID",
      "Gotowe zdjęcie AI wgrywa się w karcie modelu.",
    );

  const ids = photos.map(({ id }) => id);
  if (new Set(ids).size !== ids.length)
    throw new AppError("INVALID", "Nieprawidłowe dane.");
  const known = await readPhotos(ids);
  for (const { id, ai } of photos) {
    const photo = known.get(id);
    if (
      photo &&
      (!belongsTo(photo, owner) || Boolean(photo.ai) !== Boolean(ai))
    )
      throw new AppError(
        "INVALID",
        "To zdjęcie należy do innego importu albo modelu.",
      );
  }

  const now = new Date().toISOString();
  const batch = adminDB.batch();
  const all = photos.map(({ id, fileName, takenAt, contentType, ai }) => {
    const existing = known.get(id);
    if (existing) return { photo: existing, contentType };
    const document: DraftPhoto = {
      ...(owner.kind === "import"
        ? { importId: owner.importId }
        : { draftId: owner.draftId }),
      fileName,
      takenAt,
      thumbPath: thumbPathOf(id),
      ...(ai
        ? {
            ai,
            versionId: AI_VERSION_ID,
            versions: [
              {
                id: AI_VERSION_ID,
                path: versionPathOf(id, AI_VERSION_ID, contentType),
                kind: "ai" as const,
              },
            ],
          }
        : { rawPath: rawPathOf(id, contentType), versions: [] }),
      state: "uploading",
      updatedAt: now,
    };
    // `create` fails when another request made the document meanwhile; the next attempt reads it.
    batch.create(draftPhotos().doc(id), newPhotoDocument(document));
    return { photo: { ...document, id }, contentType };
  });
  await batch.commit();

  return Promise.all(
    all.map(async ({ photo, contentType }): Promise<PhotoUpload> => {
      // Confirmed before: no new address, so its files are not overwritten.
      const path = photo.state === "uploading" ? usedPathOf(photo) : undefined;
      if (!path) return { photoId: photo.id, file: null, thumb: null };
      const [file, thumb] = await Promise.all([
        createUploadTarget(path, contentType),
        createUploadTarget(photo.thumbPath, "image/jpeg"),
      ]);
      return { photoId: photo.id, file, thumb };
    }),
  );
}

const hasFiles = async (photo: DraftPhotoWithId): Promise<boolean> => {
  const path = usedPathOf(photo);
  if (!path) return false;
  const found = await Promise.all([path, photo.thumbPath].map(fileExists));
  return found.every(Boolean);
};

/**
 * Checks that the files exist, then calls `requestCutout`. An AI photo goes to `createAiPhoto` and never to the cutout
 * (K37). Photos without a file stay "uploading" and come back in `missing`, like ids without a document.
 */
export async function confirmUploads(
  actor: Actor,
  { photoIds }: { photoIds: string[] },
): Promise<{ photos: DraftPhotoView[]; missing: string[] }> {
  authorize(actor, "panel.access");
  const known = await readPhotos(photoIds);
  for (const id of new Set([...known.values()].map(ownerOf)))
    await requireLock(actor, id);

  const uploading = [...known.values()].filter(
    ({ state }) => state === "uploading",
  );
  const arrived = await Promise.all(uploading.map(hasFiles));
  const present = uploading.filter((_, index) => arrived[index]);

  const raw = present.filter(({ ai }) => !ai).map(({ id }) => id);
  if (raw.length > 0) await requestCutout(actor, raw);
  for (const { id, draftId, fileName, thumbPath, versions, ai } of present) {
    const version = versions.find(({ id }) => id === AI_VERSION_ID);
    if (!ai || !draftId || !version) continue;
    await createAiPhoto(actor, {
      id,
      draftId,
      fileName,
      thumbPath,
      version: { ...version, kind: "ai" },
      ai,
    });
  }

  const absent = new Set(
    uploading
      .filter((photo) => !present.includes(photo))
      .map((photo) => photo.id),
  );
  const current = await readPhotos(
    photoIds.filter((id) => known.has(id) && !absent.has(id)),
  );
  return {
    photos: await Promise.all(
      photoIds.flatMap((id) => {
        const photo = current.get(id);
        return photo ? [withUrls(photo)] : [];
      }),
    ),
    missing: photoIds.filter((id) => !current.has(id)),
  };
}

/** The photo of a replacement, with the lock of its owner. */
async function replaceable(
  actor: Actor,
  photoId: string,
): Promise<DraftPhotoWithId> {
  const photo = (await readPhotos([photoId])).get(photoId);
  if (!photo) throw new AppError("NOT_FOUND", "Tego zdjęcia już nie ma.");
  await requireLock(actor, ownerOf(photo));
  if (photo.ai)
    throw new AppError("INVALID", "Zdjęcia AI nie podmienia się plikiem.");
  if (photo.state === "uploading")
    throw new AppError("INVALID", "Zdjęcie jeszcze się wgrywa.");
  return photo;
}

/**
 * "Podmień plikiem". Refuses an AI photo (F5 §9). Null when the photo has this version already: no address, so its file
 * cannot be overwritten, and a window whose confirmation got lost goes straight to the confirmation.
 */
export async function startReplacement(
  actor: Actor,
  { photoId, versionId, contentType }: StartReplacement,
): Promise<UploadTarget | null> {
  authorize(actor, "panel.access");
  const photo = await replaceable(actor, photoId);
  if (photo.versions.some(({ id }) => id === versionId)) return null;
  return createUploadTarget(
    versionPathOf(photoId, versionId, contentType),
    contentType,
  );
}

/** Checks the file and adds it with `addPhotoVersion` as "replaced". Repeatable. */
export async function confirmReplacement(
  actor: Actor,
  { photoId, versionId, contentType }: ConfirmReplacement,
): Promise<DraftPhotoView> {
  authorize(actor, "panel.access");
  const photo = await replaceable(actor, photoId);
  // Added already. Adding it again would choose it again, also after "Przywróć".
  if (photo.versions.some(({ id }) => id === versionId)) {
    await settleCutout(actor, [photoId]);
    return withUrls(photo);
  }
  const path = versionPathOf(photoId, versionId, contentType);
  if (!(await fileExists(path)))
    throw new AppError("INVALID", "Plik nie dotarł. Spróbuj ponownie.");
  await preparePhotoChange(actor, photo);
  const added = await addPhotoVersion(photoId, {
    id: versionId,
    path,
    kind: "replaced",
  });
  const current = (await readPhotos([photoId])).get(photoId);
  if (added === "no_photo" || !current) {
    await deletePhotoFiles(photoId);
    throw new AppError("NOT_FOUND", "Tego zdjęcia już nie ma.");
  }
  await settleCutout(actor, [photoId]);
  return withUrls(current);
}
