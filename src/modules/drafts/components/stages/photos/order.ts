/** Pure changes of the photo order. Each takes the newest data of the stage, so two of them do not undo each other. */
import { sectionImages } from "@/modules/drafts/description";
import type { ProductDraft, StageData } from "@/modules/drafts/schemas";

export type PhotoColors = StageData<"photos">["colors"];

export const colorOf = (colors: PhotoColors, photoId: string) =>
  colors.find(({ photoIds }) => photoIds.includes(photoId));

export const removePhoto = (
  colors: PhotoColors,
  photoId: string,
): PhotoColors =>
  colors.map((color) => ({
    ...color,
    photoIds: color.photoIds.filter((id) => id !== photoId),
  }));

/** Moves or brings back a photo. An index past the end puts it at the end. */
export const placePhoto = (
  colors: PhotoColors,
  photoId: string,
  colorId: string,
  index: number,
): PhotoColors =>
  removePhoto(colors, photoId).map((color) => {
    if (color.id !== colorId) return color;
    const photoIds = [...color.photoIds];
    photoIds.splice(index, 0, photoId);
    return { ...color, photoIds };
  });

/** A new photo goes to the end, but before the photos of its batch that arrived earlier and were chosen after it. */
export function addInBatchOrder(
  colors: PhotoColors,
  photoId: string,
  colorId: string,
  batch: string[],
): PhotoColors {
  if (colorOf(colors, photoId)) return colors;
  const later = batch.slice(batch.indexOf(photoId) + 1);
  const photoIds = colors.find(({ id }) => id === colorId)?.photoIds ?? [];
  const at = photoIds.findIndex((id) => later.includes(id));
  return placePhoto(colors, photoId, colorId, at === -1 ? photoIds.length : at);
}

/** The description points at photos by number: true when one of the used numbers is past `index`. */
export const usesNumbersAfter = (
  { description }: Pick<ProductDraft, "description">,
  index: number,
): boolean =>
  description
    .flatMap(sectionImages)
    .some((image) => image !== "" && Number(image) > index);
