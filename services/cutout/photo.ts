/** What happens to a photo before and after the model. The model itself is in `server.ts`. */
import sharp from "sharp";
import {
  correctColors,
  findSubject,
  maskToAlpha,
  PHOTO_MARGIN,
  PHOTO_SIZE,
  placeOnCanvas,
} from "../../src/lib/photoFormat.ts";

/** The model reads the photo and answers with a mask on a square of this side. */
export const MASK_SIZE = 1024;
const MAX_PIXELS = 60_000_000;
const RESIZE = { fit: "fill", kernel: "lanczos3" } as const;

/** The same file would be refused again, so the app does not retry. */
export class Rejected extends Error {
  readonly reason: "no_subject" | "unreadable" | "too_large";

  constructor(reason: Rejected["reason"]) {
    super(reason);
    this.reason = reason;
  }
}

/** RGB bytes, row by row. */
export type Photo = { pixels: Buffer; width: number; height: number };

const rgb = ({ pixels, width, height }: Photo) =>
  sharp(pixels, { raw: { width, height, channels: 3 } });

const grey = (pixels: Buffer, width: number, height: number) =>
  sharp(pixels, { raw: { width, height, channels: 1 } });

/**
 * Decodes the file: turned as its EXIF says, converted from its colour profile
 * to sRGB, transparent parts on white.
 */
export async function readPhoto(file: Buffer): Promise<Photo> {
  try {
    // The size comes from the header, before anything is decoded.
    const image = sharp(file, { failOn: "error", limitInputPixels: false });
    const { width, height } = await image.metadata();
    if (width * height > MAX_PIXELS) throw new Rejected("too_large");

    const { data, info } = await image
      .autoOrient()
      .flatten({ background: "white" })
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { pixels: data, width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof Rejected) throw error;
    throw new Rejected("unreadable");
  }
}

/** The photo as the model wants it: planar RGB from 0 to 1. */
export async function toModelInput(photo: Photo): Promise<Float32Array> {
  const small = await rgb(photo)
    .resize(MASK_SIZE, MASK_SIZE, RESIZE)
    .raw()
    .toBuffer();
  const size = MASK_SIZE * MASK_SIZE;
  const input = new Float32Array(3 * size);
  for (let i = 0; i < size; i++) {
    for (let channel = 0; channel < 3; channel++)
      input[channel * size + i] = small[i * 3 + channel] / 255;
  }
  return input;
}

/** The mask of the model (values from 0 to 1) as alpha of the whole photo. */
async function toAlpha(mask: Float32Array, photo: Photo): Promise<Buffer> {
  const bytes = Buffer.from(
    Uint8ClampedArray.from(mask, (value) => Math.round(value * 255)).buffer,
  );
  // A light blur takes the small teeth off the edge.
  const smooth = await grey(bytes, MASK_SIZE, MASK_SIZE)
    .blur(1)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const alpha = await grey(smooth, MASK_SIZE, MASK_SIZE)
    .resize(photo.width, photo.height, RESIZE)
    .extractChannel(0)
    .raw()
    .toBuffer();
  maskToAlpha(alpha);
  return alpha;
}

/** Cuts the shoe out, crops to it, corrects its colours and puts it on white. */
export async function composePhoto(
  photo: Photo,
  mask: Float32Array,
): Promise<Buffer> {
  const alpha = await toAlpha(mask, photo);
  const box = findSubject(alpha, photo.width, photo.height, 1);
  // Nothing found, or "everything is the shoe": there is no background.
  if (!box || alpha.every((value) => value === 255))
    throw new Rejected("no_subject");

  const place = placeOnCanvas(box.width, box.height, PHOTO_MARGIN);
  const colors = await rgb(photo)
    .extract(box)
    .resize(place.width, place.height, RESIZE)
    .raw()
    .toBuffer();
  const cover = await grey(alpha, photo.width, photo.height)
    .extract(box)
    .resize(place.width, place.height, RESIZE)
    .extractChannel(0)
    .raw()
    .toBuffer();
  correctColors(colors, 3);

  const canvas = Buffer.alloc(PHOTO_SIZE * PHOTO_SIZE * 3, 255);
  for (let i = 0; i < cover.length; i++) {
    const x = place.left + (i % place.width);
    const y = place.top + Math.floor(i / place.width);
    const at = (y * PHOTO_SIZE + x) * 3;
    const a = cover[i] / 255;
    for (let channel = 0; channel < 3; channel++)
      canvas[at + channel] = Math.round(
        colors[i * 3 + channel] * a + 255 * (1 - a),
      );
  }

  return rgb({ pixels: canvas, width: PHOTO_SIZE, height: PHOTO_SIZE })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
