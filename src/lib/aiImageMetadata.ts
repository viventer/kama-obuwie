/**
 * The mark Google requires in a file made by AI (F5 spec §2, K12): XMP `Iptc4xmpExt:DigitalSourceType` =
 * `http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`. Works on the bytes of the container and
 * never decodes or compresses the image again.
 *
 * Only XMP counts: the C2PA manifest of a model can name the same value, and Google reads the XMP field.
 */

export const TRAINED_ALGORITHMIC_MEDIA =
  "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

const XMP = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"><Iptc4xmpExt:DigitalSourceType>${TRAINED_ALGORITHMIC_MEDIA}</Iptc4xmpExt:DigitalSourceType></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** The identifier of the XMP segment of a JPEG, and the keyword of the XMP chunk of a PNG. */
const JPEG_XMP = "http://ns.adobe.com/xap/1.0/\0";
const PNG_XMP = "XML:com.adobe.xmp\0";
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const APP0 = 0xe0;
const APP1 = 0xe1;
const START_OF_SCAN = 0xda;

const startsWith = (bytes: Uint8Array, at: number, text: string): boolean =>
  decoder.decode(bytes.subarray(at, at + text.length)) === text;

const isJpeg = (bytes: Uint8Array): boolean =>
  bytes[0] === 0xff && bytes[1] === 0xd8;

const isPng = (bytes: Uint8Array): boolean =>
  PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const result = new Uint8Array(
    parts.reduce((sum, part) => sum + part.length, 0),
  );
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
};

/** The segments before the picture data. Stops at anything that is not a whole segment. */
function jpegSegments(bytes: Uint8Array) {
  const segments: { marker: number; start: number; end: number }[] = [];
  let at = 2;
  while (
    at + 4 <= bytes.length &&
    bytes[at] === 0xff &&
    bytes[at + 1] !== START_OF_SCAN
  ) {
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (end > bytes.length) break;
    segments.push({ marker: bytes[at + 1], start: at, end });
    at = end;
  }
  return segments;
}

const uint32 = (bytes: Uint8Array, at: number): number =>
  new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);

function pngChunks(bytes: Uint8Array) {
  const chunks: { type: string; start: number; end: number }[] = [];
  let at = PNG_SIGNATURE.length;
  while (at + 12 <= bytes.length) {
    // Length, type, data, CRC.
    const end = at + 12 + uint32(bytes, at);
    if (end > bytes.length) break;
    chunks.push({
      type: decoder.decode(bytes.subarray(at + 4, at + 8)),
      start: at,
      end,
    });
    at = end;
  }
  return chunks;
}

/** The texts of the XMP packets of the file. A compressed one of a PNG cannot be read and counts as none. */
function xmpPackets(bytes: Uint8Array): string[] {
  if (isJpeg(bytes))
    return jpegSegments(bytes)
      .filter(
        ({ marker, start }) =>
          marker === APP1 && startsWith(bytes, start + 4, JPEG_XMP),
      )
      .map(({ start, end }) =>
        decoder.decode(bytes.subarray(start + 4 + JPEG_XMP.length, end)),
      );
  if (isPng(bytes))
    return pngChunks(bytes)
      .filter(
        ({ type, start }) =>
          type === "iTXt" && startsWith(bytes, start + 8, PNG_XMP),
      )
      .map(({ start, end }) =>
        decoder.decode(bytes.subarray(start + 8 + PNG_XMP.length, end - 4)),
      );
  return [];
}

export const hasAiMetadata = (bytes: Uint8Array): boolean =>
  xmpPackets(bytes).some(
    (packet) =>
      packet.includes("DigitalSourceType") &&
      packet.includes(TRAINED_ALGORITHMIC_MEDIA),
  );

/** CRC-32 of PNG (ISO 3309). */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1)
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** After the start of the image and the segments that have to come first: JFIF (APP0) and Exif (APP1). */
function markJpeg(bytes: Uint8Array): Uint8Array {
  let at = 2;
  for (const { marker, start, end } of jpegSegments(bytes)) {
    if (
      marker !== APP0 &&
      !(marker === APP1 && startsWith(bytes, start + 4, "Exif\0\0"))
    )
      break;
    at = end;
  }
  const data = encoder.encode(`${JPEG_XMP}${XMP}`);
  const length = data.length + 2;
  return concat(
    bytes.subarray(0, at),
    new Uint8Array([0xff, APP1, length >> 8, length & 0xff]),
    data,
    bytes.subarray(at),
  );
}

/** An `iTXt` chunk before the first picture data: not compressed, without a language. */
function markPng(bytes: Uint8Array): Uint8Array {
  const at = pngChunks(bytes).find(({ type }) => type === "IDAT")?.start;
  if (at === undefined) return bytes;
  const typeAndData = concat(
    encoder.encode(`iTXt${PNG_XMP}`),
    new Uint8Array(4),
    encoder.encode(XMP),
  );
  const chunk = new Uint8Array(typeAndData.length + 8);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, typeAndData.length - 4);
  chunk.set(typeAndData, 4);
  view.setUint32(chunk.length - 4, crc32(typeAndData));
  return concat(bytes.subarray(0, at), chunk, bytes.subarray(at));
}

/**
 * The same bytes when the mark is there. Else JPEG gets an XMP segment (APP1) and PNG an `iTXt` chunk
 * `XML:com.adobe.xmp`, because the model may send PNG although JPEG is asked. Another type comes back unchanged and
 * the caller logs it. An XMP packet without the mark stays, and the new one goes before it, where a reader looks first.
 */
export function ensureAiMetadata(bytes: Uint8Array): Uint8Array {
  if (hasAiMetadata(bytes)) return bytes;
  if (isJpeg(bytes)) return markJpeg(bytes);
  if (isPng(bytes)) return markPng(bytes);
  return bytes;
}
