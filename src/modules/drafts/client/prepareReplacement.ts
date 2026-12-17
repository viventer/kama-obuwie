import {
  correctColors,
  findSubject,
  PHOTO_MARGIN,
  PHOTO_SIZE,
  placeOnCanvas,
  type Rect,
} from "@/lib/photoFormat";
import { MAX_PHOTO_BYTES, type PhotoType } from "../action-schemas";

/**
 * "Podmień plikiem" (F1b spec §3), done in the browser, so it works also when the cutout service does not. A file with
 * transparency is cropped to the shoe, gets the margin and the colours of the automatic result. Any other one is placed
 * whole and unchanged. Both end as a 1280 × 1280 JPEG on white.
 */
export type PreparedReplacement =
  | { kind: "ready"; file: File }
  /** `message` is for the user. The photo stays as it was. */
  | { kind: "refused"; message: string };

const UNREADABLE = "Nie da się odczytać pliku zdjęcia.";

export async function prepareReplacement(
  file: File,
): Promise<PreparedReplacement> {
  if (file.size > MAX_PHOTO_BYTES)
    return refused("Plik jest za duży: najwyżej 30 MB.");

  let type: PhotoType | null;
  let bitmap: ImageBitmap;
  try {
    type = await typeOf(file);
    if (!type) return refused("Wybierz plik JPEG, PNG albo WebP.");
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return refused(UNREADABLE);
  }

  try {
    const alpha = type === "image/jpeg" ? null : readAlpha(bitmap);
    if (alpha?.transparent && !alpha.subject)
      return refused("Plik jest całkiem przezroczysty.");
    const jpeg = await toJpeg(
      alpha?.transparent && alpha.subject
        ? cutOut(bitmap, alpha.subject)
        : whole(bitmap),
    );
    const name = `${file.name.replace(/\.[^.]*$/, "")}.jpg`;
    return {
      kind: "ready",
      file: new File([jpeg], name, { type: "image/jpeg" }),
    };
  } catch {
    // The browser runs out of memory or refuses a canvas of this size.
    return refused(
      "Nie udało się przygotować zdjęcia. Zmniejsz plik i spróbuj ponownie.",
    );
  } finally {
    bitmap.close();
  }
}

const refused = (message: string): PreparedReplacement => ({
  kind: "refused",
  message,
});

/** By the first bytes: the type that the browser reports comes only from the name of the file. */
async function typeOf(file: File): Promise<PhotoType | null> {
  const head = String.fromCharCode(
    ...new Uint8Array(await file.slice(0, 12).arrayBuffer()),
  );
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") return "image/webp";
  return null;
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No 2d context");
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

/** Small enough for every browser: a canvas of a whole large photo can be refused. */
const TILE = 2048;

/** Whether any pixel is not opaque, and the rectangle of those that are not fully transparent. */
function readAlpha(bitmap: ImageBitmap): {
  transparent: boolean;
  subject: Rect | null;
} {
  const { context } = canvasOf(
    Math.min(TILE, bitmap.width),
    Math.min(TILE, bitmap.height),
  );
  let transparent = false;
  let left = bitmap.width;
  let top = bitmap.height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < bitmap.height; y += TILE) {
    for (let x = 0; x < bitmap.width; x += TILE) {
      const width = Math.min(TILE, bitmap.width - x);
      const height = Math.min(TILE, bitmap.height - y);
      context.clearRect(0, 0, width, height);
      context.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
      const { data } = context.getImageData(0, 0, width, height);
      for (let i = 3; !transparent && i < data.length; i += 4)
        transparent = data[i] < 255;
      const found = findSubject(data, width, height, 4);
      if (!found) continue;
      left = Math.min(left, x + found.left);
      top = Math.min(top, y + found.top);
      right = Math.max(right, x + found.left + found.width);
      bottom = Math.max(bottom, y + found.top + found.height);
    }
  }
  return {
    transparent,
    subject:
      right > left
        ? { left, top, width: right - left, height: bottom - top }
        : null,
  };
}

/** The photo as it is, inside the white square. */
function whole(bitmap: ImageBitmap): HTMLCanvasElement {
  const { canvas, context } = canvasOf(PHOTO_SIZE, PHOTO_SIZE);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const to = placeOnCanvas(bitmap.width, bitmap.height, 0);
  context.drawImage(bitmap, to.left, to.top, to.width, to.height);
  return canvas;
}

/**
 * The shoe with the margin and the colours, then laid on white here and not by the canvas, so the colours change before
 * the edge is mixed with white, as in the service. The canvas resizes with premultiplied alpha, so no dark edge.
 */
function cutOut(bitmap: ImageBitmap, subject: Rect): HTMLCanvasElement {
  const { canvas, context } = canvasOf(PHOTO_SIZE, PHOTO_SIZE);
  const to = placeOnCanvas(subject.width, subject.height, PHOTO_MARGIN);
  context.drawImage(
    bitmap,
    subject.left,
    subject.top,
    subject.width,
    subject.height,
    to.left,
    to.top,
    to.width,
    to.height,
  );
  const image = context.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const { data } = image;
  correctColors(data, 4);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    for (let channel = i; channel < i + 3; channel++)
      data[channel] = data[channel] * alpha + 255 * (1 - alpha);
    data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No JPEG"))),
      "image/jpeg",
      0.95,
    ),
  );
}
