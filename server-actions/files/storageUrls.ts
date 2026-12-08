import "server-only";

import { adminStorage } from "@/firebase/firebaseAdmin";
import { ImageUrlSchema } from "@/firebase/schemas/otherSchemas";

// Wewnętrzne (bez sprawdzania sesji) wersje getImageUrl/getImagesUrls.
// Używane przez storefront i kod serwerowy. Wersje wystawione klientowi
// (server actions) są w files.ts i wymagają sesji.

export const getImageUrl = async function (
  filePath: string,
): Promise<string | null> {
  const bucket = adminStorage.bucket();
  const fileRef = bucket.file(filePath);
  const imageUrl = fileRef.publicUrl();

  if (!imageUrl) {
    return null;
  }

  return imageUrl;
};

export const getImagesUrls = async function (
  filePaths: string[],
): Promise<string[] | null> {
  const bucket = adminStorage.bucket();
  const urls: string[] = [];

  for (const filePath of filePaths) {
    const fileRef = bucket.file(filePath);
    const imageUrl = fileRef.publicUrl();

    try {
      ImageUrlSchema.parse(imageUrl);
      urls.push(imageUrl);
    } catch {
      return null;
    }
  }

  return urls;
};
