import { describe, expect, it } from "vitest";
import {
  aiPhotoId,
  PHOTO_PRICE_USD,
  type PhotoKind,
  photoSubjectKey,
  placeAiPhoto,
} from "@/modules/drafts/photoProposal";
import { DraftIdSchema } from "@/modules/drafts/schemas";
import { AI_MODELS } from "@/server/ai/models";

describe("AI photos", () => {
  it("puts the photo in the place of the one of its kind, else a thumbnail first and a photo in use last", () => {
    const made = (kind: PhotoKind) => ({
      ai: { kind, format: "square" as const },
    });
    const photos = {
      a: {},
      oldThumb: made("thumb"),
      oldUse: made("use"),
    };
    const cases: Array<[string[], PhotoKind, string[]]> = [
      [["a"], "thumb", ["new", "a"]],
      [["a"], "use", ["a", "new"]],
      [["a", "oldThumb", "oldUse"], "thumb", ["a", "new", "oldUse"]],
      [["a", "oldThumb", "oldUse"], "use", ["a", "oldThumb", "new"]],
      [["a", "new"], "thumb", ["a", "new"]],
    ];
    for (const [photoIds, kind, expected] of cases)
      expect(placeAiPhoto({ photoIds }, photos, "new", kind)).toEqual(expected);
  });

  it("gives a version one id of a document, another once the numbers start again", () => {
    const key = photoSubjectKey("d".repeat(64), "c".repeat(64), "thumb");
    const id = aiPhotoId(key, { n: 1, createdAt: "2026-12-17T10:00:00.000Z" });

    expect(DraftIdSchema.safeParse(id).success).toBe(true);
    expect(
      aiPhotoId(key, { n: 1, createdAt: "2026-12-17T10:00:00.000Z" }),
    ).toBe(id);
    expect(
      aiPhotoId(key, { n: 1, createdAt: "2027-01-17T10:00:00.000Z" }),
    ).not.toBe(id);
  });

  it("shows the price of the model next to the button", () => {
    expect(PHOTO_PRICE_USD).toBe(AI_MODELS.photos.typicalPerImage);
  });
});
