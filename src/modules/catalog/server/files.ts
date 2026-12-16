import "server-only";

import archiver from "archiver";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminStorage } from "@/server/firebase";
import { getDocumentFromAdminDB } from "@/server/firestore";
import type { EditedPhoto, ProductWithId, RawPhoto } from "../schemas";

const HOUR_MS = 60 * 60 * 1000;

export async function uploadImage(
  actor: Actor,
  file: File,
  filePath: string,
): Promise<string> {
  authorize(actor, "panel.access");

  const fileRef = adminStorage.bucket().file(filePath);
  await fileRef.save(Buffer.from(await file.arrayBuffer()), {
    metadata: { contentType: file.type },
  });
  await fileRef.makePublic();
  return fileRef.publicUrl();
}

export async function deleteImage(
  actor: Actor,
  filePath: string,
): Promise<void> {
  authorize(actor, "panel.access");
  // A file that is already gone must not block replacing the photo.
  await adminStorage.bucket().file(filePath).delete({ ignoreNotFound: true });
}

/** Deletes the file and takes it off the product. */
export async function deleteRawPhoto(
  actor: Actor,
  filePath: string,
  productId: string,
): Promise<void> {
  authorize(actor, "panel.access");

  await adminStorage.bucket().file(filePath).delete();

  const { data: product, ref } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  if (!product?.rawPhotos) return;
  product.rawPhotos = product.rawPhotos.filter(
    (photo: RawPhoto) => photo.filePath !== filePath,
  );
  await ref.set(product);
}

/** Deletes the files in the product's photo folder that the product no longer lists. */
export async function deleteUnusedPhotos(
  actor: Actor,
  productId: string,
  folder: "raw-photos" | "edited-photos",
): Promise<void> {
  authorize(actor, "panel.access");

  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    productId,
  );
  const used =
    folder === "raw-photos"
      ? product?.rawPhotos?.map((photo: RawPhoto) => photo.filePath)
      : product?.editedPhotos?.map((photo: EditedPhoto) => photo.filePath);

  const prefix = `products/${folder}/${product?.productType || "obuwie"}/${productId}/`;
  const [files] = await adminStorage.bucket().getFiles({ prefix });
  await Promise.all(
    files
      .filter((file) => !(used ?? []).includes(file.name))
      .map((file) => file.delete()),
  );
}

/** Packs a storage folder into a ZIP that stays for an hour and returns its signed link. */
export async function createPhotosArchive(
  actor: Actor,
  folderPath: string,
  downloadNameRaw: string | undefined,
): Promise<{ downloadUrl: string; filename: string }> {
  authorize(actor, "panel.access");
  if (!folderPath.startsWith("products/")) {
    throw new AppError("INVALID", "Nieprawidłowy folder ze zdjęciami.");
  }
  const downloadName = downloadNameRaw?.match(/^[\w-]+$/)
    ? downloadNameRaw
    : "images";

  const [files] = await adminStorage.bucket().getFiles({ prefix: folderPath });
  return archiveFiles(
    files
      .map(({ name }) => ({
        path: name,
        name: name.replace(`${folderPath}/`, ""),
      }))
      .filter(({ name }) => name),
    downloadName,
  );
}

/**
 * Packs files of the storage into a ZIP that stays for an hour and returns its signed link. `name` is the name in the
 * archive. `downloadName` holds only letters, digits, "-" and "_". No access check: the calling service authorizes.
 */
export async function archiveFiles(
  entries: Array<{ path: string; name: string }>,
  downloadName: string,
): Promise<{ downloadUrl: string; filename: string }> {
  if (entries.length === 0) {
    throw new AppError("NOT_FOUND", "Brak plików.");
  }

  const bucket = adminStorage.bucket();
  const tempFile = bucket.file(
    `temp-downloads/${downloadName}-${Date.now()}.zip`,
  );
  const writeStream = tempFile.createWriteStream({
    metadata: {
      contentType: "application/zip",
      metadata: { deleteAt: new Date(Date.now() + HOUR_MS).toISOString() },
    },
  });
  const archive = archiver("zip", { zlib: { level: 6 } });
  archive.pipe(writeStream);
  for (const { path, name } of entries) {
    archive.append(bucket.file(path).createReadStream(), { name });
  }
  await archive.finalize();
  await new Promise((resolve, reject) => {
    writeStream.on("finish", resolve);
    writeStream.on("error", reject);
  });

  const [downloadUrl] = await tempFile.getSignedUrl({
    action: "read",
    expires: Date.now() + HOUR_MS,
  });
  return { downloadUrl, filename: `${downloadName}.zip` };
}
