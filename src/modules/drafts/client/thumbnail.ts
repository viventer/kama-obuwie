import { createLimit } from "./limit";

/** The longer side of the thumbnail that goes to Storage (F2 reads it). */
const LONG_SIDE = 1024;

export type Thumbnail = {
  /** JPEG. */
  blob: Blob;
  /** Of the photo itself, turned as its EXIF says. */
  width: number;
  height: number;
};

/** Decoding takes about 4 bytes of memory per pixel, so only two photos at a time. */
const decoding = createLimit(2);
const made = new WeakMap<Blob, Promise<Thumbnail>>();

/**
 * The thumbnail of a photo, made once per file: the screen shows it before the upload, and the upload sends it. Rejects
 * when the file cannot be read as a picture.
 */
export function thumbnailOf(file: Blob): Promise<Thumbnail> {
  let thumbnail = made.get(file);
  if (!thumbnail) {
    thumbnail = decoding(() => draw(file));
    made.set(file, thumbnail);
    // So that trying again reads the file again.
    thumbnail.catch(() => made.delete(file));
  }
  return thumbnail;
}

async function draw(file: Blob): Promise<Thumbnail> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, LONG_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    // JPEG has no transparency: without this a transparent PNG gets a black background.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("No thumbnail");
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}
