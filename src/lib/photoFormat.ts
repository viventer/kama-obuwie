/**
 * The look of a product photo without its background: size, position and colours. Used by the browser ("Podmień
 * plikiem", canvas `ImageData`) and by `services/cutout`, which runs this file in Node 22 as it is. So: no imports, and
 * only syntax that Node can strip (no enums, namespaces or parameter properties).
 *
 * Pixels are raw bytes, row by row. The functions that change them do it in place.
 */

/** The finished photo is a white square of this side. */
export const PHOTO_SIZE = 1280;
/** White space around a cut out shoe. A photo without transparency is placed whole, with margin 0. */
export const PHOTO_MARGIN = 50;

/** The sliders of the owner's script, from -100 to 100. Those that are 0 there are left out. */
export const PHOTO_COLORS = { brightness: 10, contrast: 10, saturation: 5 };

type Pixels = Uint8Array | Uint8ClampedArray;

export type Rect = { left: number; top: number; width: number; height: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const ALPHA_OF_MASK = Uint8Array.from({ length: 256 }, (_, mask) =>
  Math.round(clamp01((mask - 16) / 224) * 255),
);

/** Turns the mask of the model (one byte a pixel) into alpha: weak remains in the background go, the soft edge stays. */
export function maskToAlpha(mask: Pixels): void {
  for (let i = 0; i < mask.length; i++) mask[i] = ALPHA_OF_MASK[mask[i]];
}

/**
 * The smallest rectangle with every pixel whose alpha is not 0, or null when there is none. `channels`: 1 for alpha
 * alone, 4 for RGBA. Reads only the space around the subject, so a 60 megapixel mask is fine.
 */
export function findSubject(
  pixels: Pixels,
  width: number,
  height: number,
  channels: 1 | 4,
): Rect | null {
  const alpha = channels - 1;
  const stride = width * channels;
  const isRowEmpty = (y: number) => {
    const end = (y + 1) * stride;
    for (let i = y * stride + alpha; i < end; i += channels)
      if (pixels[i] !== 0) return false;
    return true;
  };

  let top = 0;
  while (top < height && isRowEmpty(top)) top++;
  if (top === height) return null;
  let bottom = height - 1;
  while (isRowEmpty(bottom)) bottom--;

  let left = width;
  let right = -1;
  for (let y = top; y <= bottom; y++) {
    const row = y * stride + alpha;
    for (let x = 0; x < left; x++)
      if (pixels[row + x * channels] !== 0) left = x;
    for (let x = width - 1; x > right; x--)
      if (pixels[row + x * channels] !== 0) right = x;
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * Where an image of this size goes on the white square: centred, its longer side fills the square without the margin.
 * A small image is enlarged.
 */
export function placeOnCanvas(
  width: number,
  height: number,
  margin: number,
): Rect {
  const scale = (PHOTO_SIZE - 2 * margin) / Math.max(width, height);
  const placedWidth = Math.max(1, Math.round(width * scale));
  const placedHeight = Math.max(1, Math.round(height * scale));
  return {
    left: Math.floor((PHOTO_SIZE - placedWidth) / 2),
    top: Math.floor((PHOTO_SIZE - placedHeight) / 2),
    width: placedWidth,
    height: placedHeight,
  };
}

/** Brightness and contrast of one channel. A table, because they do not depend on the other channels. */
const TONE = Float64Array.from({ length: 256 }, (_, value) =>
  clamp01(
    ((value / 255) * 2 ** (PHOTO_COLORS.brightness / 100) - 0.5) *
      2 ** (PHOTO_COLORS.contrast / 100) +
      0.5,
  ),
);

/** `correct_colors` of the owner's script. `channels`: 3 for RGB, 4 for RGBA, whose alpha stays. */
export function correctColors(pixels: Pixels, channels: 3 | 4): void {
  const strength = 1 + PHOTO_COLORS.saturation / 100;
  for (let i = 0; i < pixels.length; i += channels) {
    const red = TONE[pixels[i]];
    const green = TONE[pixels[i + 1]];
    const blue = TONE[pixels[i + 2]];
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    pixels[i] = toByte(luminance + (red - luminance) * strength);
    pixels[i + 1] = toByte(luminance + (green - luminance) * strength);
    pixels[i + 2] = toByte(luminance + (blue - luminance) * strength);
  }
}

const toByte = (value: number) => Math.round(clamp01(value) * 255);
