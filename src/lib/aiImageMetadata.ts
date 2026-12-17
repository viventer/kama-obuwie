/**
 * The mark Google requires in a file made by AI (F5 spec §2, K12): XMP `Iptc4xmpExt:DigitalSourceType` =
 * `http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`. Works on the bytes of the container and
 * never decodes or compresses the image again.
 */

export const TRAINED_ALGORITHMIC_MEDIA =
  "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

/**
 * The same bytes when the mark is there. Else JPEG gets an XMP segment (APP1) and PNG an `iTXt` chunk
 * `XML:com.adobe.xmp`, because the model may send PNG although JPEG is asked. Another type comes back unchanged and
 * the caller logs it. Contract of wave 0, body by S1.
 */
export function ensureAiMetadata(bytes: Uint8Array): Uint8Array {
  return bytes;
}
