import { describe, expect, it } from "vitest";
import { exifTime, takenAtOf } from "@/modules/drafts/client/exif";
import { findImportProblems } from "@/modules/drafts/importRules";
import {
  mergeColors,
  moveColors,
  movePhotos,
  splitColors,
} from "@/modules/drafts/photoGroups";
import type { ImportCard } from "@/modules/drafts/schemas";

/** A JPEG with only the EXIF segment: the time of the shot and its offset. */
function jpegWithExif(little: boolean): ArrayBuffer {
  const tiff = Buffer.alloc(100);
  const u16 = (at: number, value: number) =>
    little ? tiff.writeUInt16LE(value, at) : tiff.writeUInt16BE(value, at);
  const u32 = (at: number, value: number) =>
    little ? tiff.writeUInt32LE(value, at) : tiff.writeUInt32BE(value, at);
  const entry = (
    at: number,
    tag: number,
    type: number,
    count: number,
    value: number,
  ) => {
    u16(at, tag);
    u16(at + 2, type);
    u32(at + 4, count);
    u32(at + 8, value);
  };
  tiff.write(little ? "II" : "MM", 0);
  u16(2, 42);
  u32(4, 8);
  u16(8, 1);
  entry(10, 0x8769, 4, 1, 26); // The pointer to the Exif directory.
  u16(26, 2);
  entry(28, 0x9003, 2, 20, 60);
  entry(40, 0x9011, 2, 7, 80);
  tiff.write("2026:12:16 10:30:00\0", 60);
  tiff.write("+01:00\0", 80);
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 8 + tiff.length]);
  const jpeg = Buffer.concat([head, Buffer.from("Exif\0\0"), tiff]);
  return new Uint8Array(jpeg).buffer;
}

describe("the time of a shot", () => {
  it.each([
    ["little endian", true],
    ["big endian", false],
  ])("is read from EXIF (%s)", (_name, little) => {
    expect(exifTime(jpegWithExif(little))?.toISOString()).toBe(
      "2026-12-16T09:30:00.000Z",
    );
  });

  it("falls back to the date of the file when EXIF is damaged or absent", async () => {
    const lastModified = Date.parse("2026-12-10T08:00:00Z");
    const cut = jpegWithExif(true).slice(0, 40);
    for (const content of [cut, "not a picture", ""]) {
      const file = new File([content], "a.jpg", { lastModified });
      expect(await takenAtOf(file)).toBe("2026-12-10T08:00:00.000Z");
    }
  });
});

const card = (
  id: string,
  brand: string,
  groups: Array<[string, string, string[]]>,
): ImportCard => ({
  id,
  brand,
  manufacturerCode: brand && "90",
  decision: null,
  groups: groups.map(([groupId, color, photoIds]) => ({
    id: groupId,
    color,
    photoIds,
  })),
});

const rank = (photoId: string) => Number(photoId.slice(1));
let next = 0;
const newId = () => `new-${++next}`;

describe("arranging an import", () => {
  const cards: ImportCard[] = [
    { ...card("a", "", [["g1", "", ["p2"]]]), decision: { kind: "separate" } },
    card("b", "Torven", [["g2", "czarny", ["p1", "p3"]]]),
  ];

  it("joins models, keeps the names of the one that empties and forgets the old answer", () => {
    expect(moveColors(cards, ["g2"], "a")).toEqual([
      card("a", "Torven", [
        ["g1", "", ["p2"]],
        ["g2", "czarny", ["p1", "p3"]],
      ]),
    ]);
  });

  it("merges two groups into one color with the photos in the order of the shots", () => {
    expect(mergeColors(cards, ["g1", "g2"], rank)).toEqual([
      card("a", "Torven", [["g1", "czarny", ["p1", "p2", "p3"]]]),
    ]);
  });

  it("moves photos to a new color or model and splits a color out again", () => {
    const moved = movePhotos(cards, ["p3"], { kind: "newColor" }, rank, newId);
    expect(moved[1]?.groups.map(({ photoIds }) => photoIds)).toEqual([
      ["p1"],
      ["p3"],
    ]);
    const added = moved[1]?.groups[1]?.id ?? "";
    expect(
      splitColors(moved, [added], newId).map(({ brand, groups }) => [
        brand,
        groups.flatMap(({ photoIds }) => photoIds),
      ]),
    ).toEqual([
      ["", ["p2"]],
      ["Torven", ["p1"]],
      ["", ["p3"]],
    ]);
  });

  it("does not approve a model with the same color twice", () => {
    const twice = card("a", "Torven", [
      ["g1", "czarny", ["p1"]],
      ["g2", "czarny", ["p2"]],
    ]);
    const problems = findImportProblems(twice, {
      photos: { p1: { state: "ready" }, p2: { state: "ready" } },
      existing: [],
      cards: [twice],
    });
    expect(problems.map(({ field, groupId }) => [field, groupId])).toEqual([
      ["color", "g1"],
      ["color", "g2"],
    ]);
  });
});
