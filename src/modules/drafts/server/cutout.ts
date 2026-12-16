import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { draftPhotos, readPhotos } from "./store";

/**
 * Removes the background of uploaded photos. The place of F1b, which replaces the body; every upload calls it. Until
 * then a photo is ready with its raw file. Skips photos that are ready already and AI photos. Repeatable.
 */
export async function requestCutout(
  actor: Actor,
  photoIds: string[],
): Promise<void> {
  authorize(actor, "panel.access");
  const photos = await readPhotos(photoIds);
  const batch = adminDB.batch();
  for (const photo of photos.values())
    if (!photo.ai && photo.state !== "ready")
      batch.update(draftPhotos().doc(photo.id), {
        state: "ready",
        updatedAt: new Date().toISOString(),
      });
  await batch.commit();
}
