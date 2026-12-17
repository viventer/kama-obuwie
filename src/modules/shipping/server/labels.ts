import "server-only";

import { adminStorage } from "@/server/firebase";

/**
 * Stores a PDF label under `labels/` with a random name and returns its path. The shipment number goes to the file's
 * metadata only. Orders keep the path they got, so older labels with other names are still read by it.
 */
export async function saveLabel(
  pdf: Buffer,
  metadata: Record<string, string>,
): Promise<string> {
  const path = `labels/${crypto.randomUUID()}.pdf`;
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
