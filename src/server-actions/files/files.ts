"use server";

import { adminStorage } from "@/firebase/firebaseAdmin";
import { getDocumentFromAdminDB } from "@/firebase/getters";
import {
  EditedPhoto,
  ProductWithId,
  RawPhoto,
} from "@/firebase/schemas/productsSchemas";
import { verifyUser } from "../auth/auth";
import { requireUser } from "../auth/session";
import {
  getImagesUrls as getImagesUrlsInternal,
  getImageUrl as getImageUrlInternal,
} from "./storageUrls";

export const getImageUrl = async (filePath: string): Promise<string | null> => {
  // Celowo bez requireUser: deterministyczny publiczny URL, bez I/O i sekretów.
  return getImageUrlInternal(filePath);
};

export const getImagesUrls = async (
  filePaths: string[],
): Promise<string[] | null> => {
  // Celowo bez requireUser: deterministyczny publiczny URL, bez I/O i sekretów.
  return getImagesUrlsInternal(filePaths);
};

export const uploadImageToStorage = async (
  bufferString: string,
  filePath: string,
  contentType: string,
): Promise<string> => {
  await requireUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();
  const fileRef = bucket.file(filePath);

  const buffer = Buffer.from(bufferString, "base64");

  await fileRef.save(buffer, {
    metadata: { contentType },
  });

  await fileRef.makePublic();

  return fileRef.publicUrl();
};

export type ImageFile = {
  base64: string;
  filePath: string;
  fileType: string;
};

export const uploadImagesToStorage = async (
  images: ImageFile[],
): Promise<string[]> => {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();

  const uploadPromises = images.map(async ({ base64, filePath, fileType }) => {
    const fileRef = bucket.file(filePath);
    const buffer = Buffer.from(base64, "base64");

    await fileRef.save(buffer, {
      metadata: { contentType: fileType },
    });

    await fileRef.makePublic();

    return fileRef.publicUrl();
  });

  const urls = await Promise.all(uploadPromises);
  return urls;
};

export const deleteImageFromStorage = async (
  filePath: string,
): Promise<void> => {
  await requireUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();
  const fileRef = bucket.file(filePath);
  await fileRef.delete();
};

export const deleteRawPhoto = async (
  filePath: string,
  productId: string,
): Promise<void> => {
  await requireUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();
  const fileRef = bucket.file(filePath);
  await fileRef.delete();

  const { data: productData, ref: productRef } =
    await getDocumentFromAdminDB<ProductWithId>("products", productId);

  if (!productData?.rawPhotos) return;

  const filteredPhotos = productData.rawPhotos.filter(
    (photo: RawPhoto) => photo.filePath !== filePath,
  );
  productData.rawPhotos = filteredPhotos;
  await productRef.set(productData);
};

export const deleteUnusedPhotosFromStorage = async (
  productId: string,
  storageEndpoint: "raw-photos" | "edited-photos",
): Promise<void> => {
  await requireUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();

  const { data: productData, ref: productRef } =
    await getDocumentFromAdminDB<ProductWithId>("products", productId);

  let photosPaths: string[] = [];
  if (storageEndpoint === "raw-photos") {
    photosPaths =
      productData?.rawPhotos?.map((photo: RawPhoto) => photo.filePath) || [];
  } else if (storageEndpoint === "edited-photos") {
    photosPaths =
      productData?.editedPhotos?.map((photo: EditedPhoto) => photo.filePath) ||
      [];
  }

  const prefix = `products/${storageEndpoint}/${
    productData?.productType || "obuwie"
  }/${productId}/`;

  const [files] = await bucket.getFiles({ prefix });

  const unusedFiles = files.filter((file) => !photosPaths.includes(file.name));

  await Promise.all(unusedFiles.map((file) => file.delete()));
};

export const getSignedUrl = async (
  filePath: string,
): Promise<string | null> => {
  await verifyUser(["ADMIN", "VERIFIED"]);

  try {
    const bucket = adminStorage.bucket();
    const fileRef = bucket.file(filePath);

    // Sprawdź czy plik istnieje
    const [exists] = await fileRef.exists();
    if (!exists) {
      return null;
    }

    // Wygeneruj signed URL ważny przez 1 godzinę
    const [signedUrl] = await fileRef.getSignedUrl({
      action: "read",
      expires: Date.now() + 60 * 60 * 1000, // 1 godzina
    });

    return signedUrl;
  } catch (error) {
    console.error("Error generating signed URL:", error);
    return null;
  }
};

export const makeFilePublic = async (filePath: string) => {
  await verifyUser(["ADMIN", "VERIFIED"]);

  const bucket = adminStorage.bucket();
  const fileRef = bucket.file(filePath);
  await fileRef.makePublic();
};
