import { beforeEach, describe, expect, it } from "vitest";
import { importFixtures } from "@/modules/drafts/fixtures";
import { PhotoImportSchema } from "@/modules/drafts/schemas";
import {
  draftPhotos,
  photoImports,
  toDocument,
} from "@/modules/drafts/server/store";
import {
  confirmReplacement,
  confirmUploads,
  startReplacement,
  startUploads,
} from "@/modules/drafts/server/uploads";
import type { Actor } from "@/server/auth/permissions";
import { adminStorage } from "@/server/firebase";
import { panelUser } from "../../drivers/ai";
import { isolateTests } from "../../support/intTests";

isolateTests();

const PHOTO = "10000000-0000-4000-8000-000000000001";
const VERSION = "20000000-0000-4000-8000-000000000002";
const [fixture] = importFixtures;

const upload = (importId: string) => ({
  owner: { kind: "import" as const, importId },
  photos: [
    {
      id: PHOTO,
      fileName: "but.jpg",
      takenAt: "2026-12-16T10:00:00.000Z",
      contentType: "image/jpeg" as const,
      size: 1,
    },
  ],
});

const stored = async () => (await draftPhotos().doc(PHOTO).get()).data();

/** What the browser does with the signed addresses. */
const put = (path: string) =>
  adminStorage
    .bucket()
    .file(path)
    .save(Buffer.from("x"), { contentType: "image/jpeg" });

async function putFiles(): Promise<void> {
  const photo = await stored();
  await put(photo?.rawPath);
  await put(photo?.thumbPath);
}

let anna: Actor;
beforeEach(async () => {
  anna = await panelUser("Anna");
  for (const id of ["first", "second"])
    await photoImports()
      .doc(id)
      .set(toDocument(PhotoImportSchema, fixture!.data.import));
});

describe("the upload of a photo", () => {
  it("makes it once, confirms only what arrived and then gives no address to overwrite it", async () => {
    const [first] = await startUploads(anna, upload("first"));
    expect(first?.file?.url).toBeTruthy();
    expect(first?.thumb?.url).toBeTruthy();
    const made = await stored();
    expect(made).toMatchObject({ importId: "first", state: "uploading" });

    // Only the thumbnail arrived.
    await put(made?.thumbPath);
    expect(await confirmUploads(anna, { photoIds: [PHOTO] })).toEqual({
      photos: [],
      missing: [PHOTO],
    });

    const [again] = await startUploads(anna, upload("first"));
    expect(again?.file).not.toBeNull();
    expect(await stored()).toEqual(made);

    await putFiles();
    const confirmed = await confirmUploads(anna, { photoIds: [PHOTO] });
    expect(confirmed.missing).toEqual([]);
    // Every upload goes to the cutout at once (F1b, K1).
    expect(confirmed.photos).toMatchObject([
      { id: PHOTO, state: "processing" },
    ]);
    expect(await startUploads(anna, upload("first"))).toEqual([
      { photoId: PHOTO, file: null, thumb: null },
    ]);
  });

  it("is refused without the lock and for a photo of another import", async () => {
    await startUploads(anna, upload("first"));
    const kasia = await panelUser("Kasia");
    await expect(startUploads(kasia, upload("first"))).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      confirmUploads(kasia, { photoIds: [PHOTO] }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(startUploads(anna, upload("second"))).rejects.toMatchObject({
      code: "INVALID",
    });
    await expect(startUploads(anna, upload("gone"))).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("can be replaced only once it is uploaded, not when AI, and the file is there", async () => {
    const replacement = {
      photoId: PHOTO,
      versionId: VERSION,
      contentType: "image/jpeg" as const,
      size: 1,
    };
    await startUploads(anna, upload("first"));
    await expect(startReplacement(anna, replacement)).rejects.toMatchObject({
      code: "INVALID",
    });

    await putFiles();
    await confirmUploads(anna, { photoIds: [PHOTO] });
    expect((await startReplacement(anna, replacement))?.url).toBeTruthy();
    await expect(confirmReplacement(anna, replacement)).rejects.toMatchObject({
      code: "INVALID",
    });

    await draftPhotos()
      .doc(PHOTO)
      .update({ ai: { kind: "studio" } });
    await expect(startReplacement(anna, replacement)).rejects.toMatchObject({
      code: "INVALID",
    });
  });
});
