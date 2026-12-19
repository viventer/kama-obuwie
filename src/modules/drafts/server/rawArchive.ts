import "server-only";

import { getProductDownloadName } from "@/modules/catalog/files";
import { archiveFiles } from "@/modules/catalog/server/service";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { variantName } from "../colors";
import { draftName, isModelName } from "../modelKey";
import { readDraft, readPhotos } from "./store";

/**
 * A ZIP with the raw files of the photos that the model uses, in a folder per color and numbered as in the card. AI
 * photos have no raw file and are left out (spec §2, criterion K36). Returns a signed link that lasts an hour.
 */
export async function createRawPhotosArchive(
  actor: Actor,
  { draftId }: { draftId: string },
): Promise<{ downloadUrl: string; filename: string }> {
  authorize(actor, "panel.access");
  const draft = await readDraft(draftId);
  if (!draft)
    throw new AppError("NOT_FOUND", "Tej wersji roboczej już nie ma.");
  const photos = await readPhotos(
    draft.colors.flatMap(({ photoIds }) => photoIds),
  );

  const entries = draft.colors.flatMap((color, colorIndex) => {
    const folder = variantName(color) || `kolor-${colorIndex + 1}`;
    return color.photoIds.flatMap((id, index) => {
      const photo = photos.get(id);
      // An upload that is not confirmed may have no file yet.
      if (!photo?.rawPath || photo.ai || photo.state === "uploading") return [];
      const fileName = photo.fileName.replace(/[\\/]/g, "-");
      return {
        path: photo.rawPath,
        name: `${folder}/${index + 1}-${fileName}`,
      };
    });
  });

  return archiveFiles(
    entries,
    getProductDownloadName({
      manufacturerCode: isModelName(draft.manufacturerCode)
        ? draft.manufacturerCode
        : draftName(draft),
      imagesType: "raw",
    }),
  );
}
