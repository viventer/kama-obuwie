import "server-only";

import { adminStorage } from "@/server/firebase";

/** Stores a PDF label under `labels/` and returns its path. */
export async function saveLabel(
  pdf: Buffer,
  name: string,
  metadata: Record<string, string>,
): Promise<string> {
  const path = `labels/${name}_${Date.now()}.pdf`;
  await adminStorage
    .bucket()
    .file(path)
    .save(pdf, {
      metadata: {
        contentType: "application/pdf",
        metadata: { ...metadata, createdAt: new Date().toISOString() },
      },
    });
  return path;
}

/** A read link to a stored label, null when the file does not exist. */
export async function signedLabelUrl(
  path: string,
  validForMs: number,
): Promise<string | null> {
  const file = adminStorage.bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) return null;
  const [url] = await file.getSignedUrl({
    action: "read",
    expires: Date.now() + validForMs,
  });
  return url;
}
