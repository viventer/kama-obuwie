import "server-only";

import { z } from "zod";

/**
 * The cutout service (`services/cutout`, Cloud Run): removes the background of one photo. It knows only the photo, not
 * models, offers or the database. The app and the service are deployed separately, so a change of this contract must
 * work with the old and the new other side.
 */

/**
 * Signed addresses of our Storage. int tests sign against the Storage emulator, which answers on its own address over
 * http; the server refuses to start with an emulator outside a demo project (`assertEmulatorsOnlyWithDemoProject`).
 */
function isStorageUrl(url: string): boolean {
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  return (
    url.startsWith("https://storage.googleapis.com/") ||
    (Boolean(emulator) && url.startsWith(`http://${emulator}/`))
  );
}

const storageUrl = z
  .url()
  .refine(isStorageUrl, "The address must point to Storage");

/** `POST {CUTOUT_SERVICE_URL}/cutout`: read the raw photo from `source`, PUT the result to `target`. */
export const CutoutRequestSchema = z.object({
  source: storageUrl,
  target: storageUrl,
});
export type CutoutRequest = z.infer<typeof CutoutRequestSchema>;

export const CutoutResultSchema = z.discriminatedUnion("status", [
  /** 200: the file is saved under `target`. */
  z.object({ status: z.literal("done") }),
  /** 422: the same photo will never give another answer. */
  z.object({
    status: z.literal("rejected"),
    reason: z.enum(["no_subject", "unreadable", "too_large"]),
  }),
]);
export type CutoutResult = z.infer<typeof CutoutResultSchema>;

/**
 * Cuts out one photo. The addresses are valid for 15 minutes and must not reach the logs.
 *
 * - `done` and `rejected` are the answers of the service (200 and 422).
 * - 429, 401 and 403 throw `RetryableError` from `@/server/background-actions/errors`: the photo surely was not done.
 * - Everything else throws an ordinary error, because the outcome is unknown: 5xx, a broken connection, an abort, an
 *   answer that does not fit the schema. The result may still appear under `target`.
 *
 * `signal` must reach the request. The service is called with an identity token of the Firebase service account whose
 * audience is the address of the service, and without a token when that address is `http://` (tests).
 */
export async function callCutoutService(
  _call: CutoutRequest & { signal: AbortSignal },
): Promise<CutoutResult> {
  throw new Error("The cutout service has no client yet");
}
