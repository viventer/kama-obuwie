import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  ensureAiMetadata,
  hasAiMetadata,
  TRAINED_ALGORITHMIC_MEDIA,
} from "@/lib/aiImageMetadata";

const bytes = (...parts: (string | number[])[]) =>
  Buffer.concat(parts.map((part) => Buffer.from(part as string)));

/** SOI, a JFIF segment, a segment of the picture, scan data, EOI. */
const JFIF = [0xff, 0xe0, 0, 4, 1, 2];
const REST = [0xff, 0xdb, 0, 3, 7, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9];
const jpeg = bytes([0xff, 0xd8], JFIF, REST);

const chunk = (type: string, data: number[]) => {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = bytes(type, data);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
const IHDR = chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
const IDAT = chunk("IDAT", [1, 2, 3]);
const png = Buffer.concat([SIGNATURE, IHDR, IDAT, chunk("IEND", [])]);

describe("AI image metadata", () => {
  it("adds an XMP segment to a JPEG after JFIF and leaves every other byte", () => {
    const marked = Buffer.from(ensureAiMetadata(jpeg));

    expect(hasAiMetadata(marked)).toBe(true);
    expect(marked.subarray(0, 8)).toEqual(jpeg.subarray(0, 8));
    expect([...marked.subarray(8, 10)]).toEqual([0xff, 0xe1]);
    const end = 8 + 2 + marked.readUInt16BE(10);
    expect(marked.subarray(12, end).toString()).toContain(
      `<Iptc4xmpExt:DigitalSourceType>${TRAINED_ALGORITHMIC_MEDIA}<`,
    );
    expect(marked.subarray(end)).toEqual(jpeg.subarray(8));
    expect(ensureAiMetadata(marked)).toBe(marked);
  });

  it("adds an iTXt chunk with its CRC to a PNG before the picture data", () => {
    const marked = Buffer.from(ensureAiMetadata(png));

    expect(hasAiMetadata(marked)).toBe(true);
    const at = SIGNATURE.length + IHDR.length;
    const length = marked.readUInt32BE(at);
    const typeAndData = marked.subarray(at + 4, at + 8 + length);
    expect(typeAndData.subarray(0, 22).toString("latin1")).toBe(
      "iTXtXML:com.adobe.xmp\0",
    );
    expect(marked.readUInt32BE(at + 8 + length)).toBe(crc32(typeAndData));
    expect(marked.subarray(0, at)).toEqual(png.subarray(0, at));
    expect(marked.subarray(at + 12 + length)).toEqual(png.subarray(at));
    expect(ensureAiMetadata(marked)).toBe(marked);
  });

  it("puts the mark into an XMP packet that is already there, so the file keeps one packet", () => {
    const packet = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>image/jpeg</dc:format></rdf:Description></rdf:RDF></x:xmpmeta>`;
    const data = bytes("http://ns.adobe.com/xap/1.0/\0", packet);
    const withXmp = bytes(
      [0xff, 0xd8],
      JFIF,
      [0xff, 0xe1, (data.length + 2) >> 8, (data.length + 2) & 0xff],
      [...data],
      REST,
    );
    const marked = Buffer.from(ensureAiMetadata(withXmp));
    expect(hasAiMetadata(marked)).toBe(true);
    const text = marked.toString("latin1");
    expect(text.split("http://ns.adobe.com/xap/1.0/").length).toBe(2);
    expect(text).toContain("<dc:format>image/jpeg</dc:format>");
    const end = 8 + 2 + marked.readUInt16BE(10);
    expect(marked.subarray(end)).toEqual(Buffer.from(REST));

    const pngWithXmp = Buffer.concat([
      SIGNATURE,
      IHDR,
      chunk("iTXt", [
        ...Buffer.from("XML:com.adobe.xmp\0"),
        0,
        0,
        0,
        0,
        ...Buffer.from(packet),
      ]),
      IDAT,
      chunk("IEND", []),
    ]);
    const markedPng = Buffer.from(ensureAiMetadata(pngWithXmp));
    expect(hasAiMetadata(markedPng)).toBe(true);
    expect(markedPng.toString("latin1").split("XML:com.adobe.xmp").length).toBe(
      2,
    );
    const at = SIGNATURE.length + IHDR.length;
    const length = markedPng.readUInt32BE(at);
    expect(markedPng.readUInt32BE(at + 8 + length)).toBe(
      crc32(markedPng.subarray(at + 4, at + 8 + length)),
    );
  });

  it("does not take the value of a C2PA manifest for the XMP field, and leaves another type alone", () => {
    const manifest = bytes(
      [0xff, 0xd8, 0xff, 0xeb, 0, TRAINED_ALGORITHMIC_MEDIA.length + 2],
      TRAINED_ALGORITHMIC_MEDIA,
      REST,
    );
    expect(hasAiMetadata(manifest)).toBe(false);
    expect(hasAiMetadata(ensureAiMetadata(manifest))).toBe(true);

    const webp = bytes("RIFF", [0, 0, 0, 0], "WEBP");
    expect(ensureAiMetadata(webp)).toBe(webp);
  });
});
