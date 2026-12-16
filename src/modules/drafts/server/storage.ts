import "server-only";

import { logError } from "@/server/errors";
import { adminStorage } from "@/server/firebase";
import { MAX_PHOTO_BYTES, type PhotoType } from "../action-schemas";
import type { DraftPhotoWithId } from "../schemas";
import type { DraftPhotoView, UploadTarget } from "../types";

/*
 * Files of drafts: `drafts/{photoId}/…`. They hang on the photo and not on the import or the model, so moving a photo
 * moves no file. Never `makePublic`: the panel reads them through signed addresses.
 */

const EXTENSIONS: Record<PhotoType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const folderOf = (photoId: string) => `drafts/${photoId}/`;

export const rawPathOf = (photoId: string, type: PhotoType) =>
  `${folderOf(photoId)}raw.${EXTENSIONS[type]}`;
export const thumbPathOf = (photoId: string) => `${folderOf(photoId)}thumb.jpg`;
/** In a folder of their own, so no id of a version can point to the raw file or the thumbnail. */
export const versionPathOf = (
  photoId: string,
  versionId: string,
  type: PhotoType,
) => `${folderOf(photoId)}versions/${versionId}.${EXTENSIONS[type]}`;

const bucket = () => adminStorage.bucket();

const UPLOAD_MS = 15 * 60_000;

/**
 * An address for one PUT from the browser. Storage itself refuses another type and a larger file, because both headers
 * are signed: the size limit is `x-goog-content-length-range` (checked on the dev bucket, see tech-notes.md of F1). The
 * bucket needs the CORS rule from there.
 */
export async function createUploadTarget(
  path: string,
  contentType: PhotoType,
): Promise<UploadTarget> {
  const sizeHeader = {
    "x-goog-content-length-range": `0,${MAX_PHOTO_BYTES}`,
  };
  const [url] = await bucket()
    .file(path)
    .getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + UPLOAD_MS,
      contentType,
      extensionHeaders: sizeHeader,
    });
  return { url, headers: { "Content-Type": contentType, ...sizeHeader } };
}

const HOUR_MS = 60 * 60_000;

/** Valid for 1 to 2 hours. The end is a full hour, so the address stays the same between reads. */
async function readUrl(path: string): Promise<string> {
  const [url] = await bucket()
    .file(path)
    .getSignedUrl({
      action: "read",
      expires: (Math.floor(Date.now() / HOUR_MS) + 2) * HOUR_MS,
    });
  return url;
}

/** The file used in the card and in the offer: the chosen version, else the raw one. */
export const usedPathOf = (
  photo: Pick<DraftPhotoWithId, "versions" | "versionId" | "rawPath">,
): string | undefined =>
  photo.versions.find(({ id }) => id === photo.versionId)?.path ??
  photo.rawPath;

export async function withUrls(
  photo: DraftPhotoWithId,
): Promise<DraftPhotoView> {
  const path = usedPathOf(photo);
  if (photo.state === "uploading" || !path)
    return { ...photo, thumbUrl: null, url: null };
  const [thumbUrl, url] = await Promise.all([
    readUrl(photo.thumbPath),
    readUrl(path),
  ]);
  return { ...photo, thumbUrl, url };
}

export async function fileExists(path: string): Promise<boolean> {
  const [exists] = await bucket().file(path).exists();
  return exists;
}

/** Every file of the photo. Safe to repeat. */
export async function deletePhotoFiles(photoId: string): Promise<void> {
  await bucket().deleteFiles({ prefix: folderOf(photoId) });
}

/**
 * After the documents are gone. A failure leaves only files that nothing points to, so it is logged and does not fail
 * the operation.
 */
export async function deleteFilesOfPhotos(photoIds: string[]): Promise<void> {
  const AT_ONCE = 20;
  for (let start = 0; start < photoIds.length; start += AT_ONCE)
    await Promise.all(
      photoIds
        .slice(start, start + AT_ONCE)
        .map((id) =>
          deletePhotoFiles(id).catch((error: unknown) =>
            logError("drafts.deletePhotoFiles", error, id),
          ),
        ),
    );
}
