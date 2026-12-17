import { beforeEach, describe, expect, it } from "vitest";
import { hasAiMetadata } from "@/lib/aiImageMetadata";
import {
  type GeneratePhotoInput,
  type PhotoKind,
  type PhotoRequest,
  photoSubjectKey,
  scenesSubjectKey,
} from "@/modules/drafts/photoProposal";
import {
  acceptAiPhoto,
  confirmAiPhoto,
  dismissPhotoError,
  generatePhoto,
  suggestScenes,
} from "@/modules/drafts/server/service";
import { draftPhotos, drafts } from "@/modules/drafts/server/store";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB, adminStorage } from "@/server/firebase";
import {
  deliver,
  jobOf,
  panelUser,
  startQstash,
  usageLog,
  viewOf,
} from "../../drivers/ai";
import { savedDraft, savedPhoto } from "../../drivers/drafts";
import { fake } from "../../drivers/fakeServices";
import { buildOffer } from "../../fixtures/offer";
import { isolateTests } from "../../support/intTests";

const DRAFT = "draft-photos";
const TARGET = { draftId: DRAFT, colorId: "c-black" };
const key = (kind: PhotoKind, colorId = TARGET.colorId) =>
  photoSubjectKey(DRAFT, colorId, kind);

const UNUSABLE = [
  "INVALID",
  "Wybierz gotowe zdjęcia tego koloru. Zdjęć z AI nie można użyć.",
];

let anna: Actor;
let kasia: Actor;

isolateTests();
beforeEach(async () => {
  startQstash();
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});

const save = (path: string, content: string) =>
  adminStorage.bucket().file(path).save(content);

/** The draft of the mockup. Every file holds its own path, so a test sees which ones reached the model. */
async function draftWithPhotos() {
  const draft = await savedDraft(DRAFT);
  for (const id of draft.colors.flatMap(({ photoIds }) => photoIds))
    await save(`drafts/${id}/thumb.jpg`, `drafts/${id}/thumb.jpg`);
  return draft;
}

const request = (change: Partial<PhotoRequest> = {}): PhotoRequest => ({
  photoIds: ["c-black-1"],
  shoe: "sneakersy damskie, EU 36–41",
  scene: "",
  format: "square",
  basePhotoId: null,
  ...change,
});

async function generate(
  kind: PhotoKind,
  change: Partial<PhotoRequest> = {},
  fix?: GeneratePhotoInput["fix"],
): Promise<void> {
  const result = await generatePhoto(anna, {
    ...TARGET,
    kind,
    request: request(change),
    fix,
  });
  expect(await deliver(jobOf(result))).toBe(200);
}

/** The files of one call of the fake gateway, as text. */
const sentFiles = (call: number): string[] =>
  (fake.aiRequests[call].body.files as { data: string }[]).map(({ data }) =>
    Buffer.from(data, "base64").toString(),
  );

const refusalOf = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) =>
      error instanceof AppError ? [error.code, error.message] : error,
  );

const photoDocuments = async () =>
  Object.fromEntries(
    (await draftPhotos().get()).docs.map((doc) => [doc.id, doc.data()]),
  );

async function setPhotos(colorId: string, photoIds: string[]): Promise<void> {
  const draft = (await drafts().doc(DRAFT).get()).data();
  await drafts()
    .doc(DRAFT)
    .update({
      colors: draft?.colors.map((color: { id: string }) =>
        color.id === colorId ? { ...color, photoIds } : color,
      ),
    });
}

/** An accepted photo in use of the color "c-white", as "To samo ujęcie" takes it. */
async function acceptedBase(id: string): Promise<string> {
  const path = `drafts/${id}/versions/ai.jpg`;
  await savedPhoto(id, {
    draftId: DRAFT,
    rawPath: undefined,
    // As `acceptAiPhoto` makes it: the preview is the file itself.
    thumbPath: path,
    versions: [{ id: "ai", path, kind: "ai" }],
    versionId: "ai",
    ai: { kind: "use", format: "portrait" },
  });
  await save(path, path);
  await setPhotos("c-white", ["c-white-1", id]);
  return path;
}

describe("AI photos", () => {
  it("sends only the chosen photos, saves the data of the version and changes no draft (K2, K8)", async () => {
    await draftWithPhotos();
    const version = "drafts/c-black-2/versions/cut.jpg";
    await draftPhotos()
      .doc("c-black-2")
      .update({
        versions: [{ id: "cut", path: version, kind: "cutout" }],
        versionId: "cut",
      });
    await save(version, version);
    const draft = (await drafts().doc(DRAFT).get()).data();
    const photos = await photoDocuments();

    await generate("thumb", {
      photoIds: ["c-black-2", "c-black-1"],
      // A thumbnail is always a square without a scene.
      format: "portrait",
      scene: "w parku",
    });

    // The used version, and the preview of a raw photo.
    expect(sentFiles(0)).toEqual([version, "drafts/c-black-1/thumb.jpg"]);
    expect(fake.aiRequests[0].body.size).toBe("1280x1280");
    expect((await viewOf(anna, key("thumb"))).versions).toMatchObject([
      {
        n: 1,
        output: request({ photoIds: ["c-black-2", "c-black-1"] }),
      },
    ]);
    expect((await drafts().doc(DRAFT).get()).data()).toEqual(draft);
    expect(await photoDocuments()).toEqual(photos);
  });

  it("refuses photos that cannot be used and a person without the lock, before anything is asked (K2, K16)", async () => {
    await draftWithPhotos();
    await draftPhotos()
      .doc("c-black-2")
      .update({ ai: { kind: "thumb", format: "square" } });
    await draftPhotos().doc("c-black-3").update({ state: "processing" });

    const ask = (change: Partial<PhotoRequest>, kind: PhotoKind = "thumb") =>
      refusalOf(
        generatePhoto(anna, { ...TARGET, kind, request: request(change) }),
      );
    // A photo of another color, one of another draft, one made by AI and one that is not ready.
    for (const photoId of [
      "c-white-1",
      "photo-of-another-draft",
      "c-black-2",
      "c-black-3",
    ]) {
      expect(await ask({ photoIds: ["c-black-1", photoId] })).toEqual(UNUSABLE);
      expect(
        await refusalOf(
          suggestScenes(anna, {
            ...TARGET,
            photoIds: [photoId],
            shoe: "sneakersy",
          }),
        ),
      ).toEqual(UNUSABLE);
    }
    expect(await ask({}, "use")).toEqual(["INVALID", "Opisz scenę."]);
    expect(await ask({ basePhotoId: "c-white-1" }, "use")).toMatchObject([
      "INVALID",
      expect.any(String),
    ]);

    // Anna holds the lock since the calls above.
    const version = { ...TARGET, kind: "thumb" as const, n: 1 };
    for (const call of [
      () =>
        generatePhoto(kasia, {
          ...TARGET,
          kind: "thumb",
          request: request(),
        }),
      () =>
        suggestScenes(kasia, {
          ...TARGET,
          photoIds: ["c-black-1"],
          shoe: "sneakersy",
        }),
      () => acceptAiPhoto(kasia, version),
      () => confirmAiPhoto(kasia, version),
      () => dismissPhotoError(kasia, { ...TARGET, kind: "thumb" }),
    ])
      expect(await refusalOf(call())).toMatchObject(["CONFLICT", {}]);

    // A published model: an offer exists.
    await drafts()
      .doc(DRAFT)
      .update({
        publication: {
          productId: "product-1",
          actionId: "action-1",
          offers: { "c-black": { offerId: "offer-1", SKU: "SKU-1" } },
        },
      });
    await adminDB
      .collection("offers")
      .doc("offer-1")
      .set(buildOffer({ allegroOffersIds: { AL1: { "38": "al-1" } } }));
    expect(await ask({})).toEqual([
      "INVALID",
      "Część ofert już działa, więc danych modelu nie można tu zmienić.",
    ]);

    expect(fake.aiRequests).toHaveLength(0);
    expect(fake.qstashMessages).toHaveLength(0);
  });

  it("corrects a version with its own data, and refuses once a photo of it is gone (K7)", async () => {
    await draftWithPhotos();
    await generate("use", { scene: "Spacer po parku." });

    await generate(
      "use",
      { photoIds: ["c-black-2"], shoe: "inne buty", scene: "Plaża." },
      { instruction: "Pokaż podeszwę", basedOn: 1 },
    );

    const view = await viewOf(anna, key("use"));
    expect(view.versions[1].output).toEqual(view.versions[0].output);
    // The photo of the version again, then the corrected image.
    expect(sentFiles(1)[0]).toBe("drafts/c-black-1/thumb.jpg");
    expect(sentFiles(1)).toHaveLength(2);
    expect((await usageLog()).map(({ taskId }) => taskId)).toEqual([
      "F5.inUse",
      "F5.inUse",
    ]);

    await setPhotos("c-black", ["c-black-2"]);
    expect(
      await refusalOf(
        generatePhoto(anna, {
          ...TARGET,
          kind: "use",
          request: request({ photoIds: ["c-black-2"], scene: "Plaża." }),
          fix: { instruction: "Jaśniej", basedOn: 2 },
        }),
      ),
    ).toEqual([
      "INVALID",
      "Usunięto zdjęcie, z którego powstała ta wersja. Zaznacz zdjęcia i wygeneruj od nowa.",
    ]);
    expect(fake.aiRequests).toHaveLength(2);
  });

  it("makes the same shot from the photo of another color, sent first and in its format (K6)", async () => {
    await draftWithPhotos();
    const base = await acceptedBase("ai-white");

    await generate("use", { basePhotoId: "ai-white", scene: "Plaża." });
    await generate("use", {}, { instruction: "Bliżej butów", basedOn: 1 });

    expect(sentFiles(0)).toEqual([base, "drafts/c-black-1/thumb.jpg"]);
    expect(sentFiles(1).slice(0, 2)).toEqual(sentFiles(0));
    expect(fake.aiRequests[0].body.size).toBe("1280x1920");
    expect((await viewOf(anna, key("use"))).versions[0].output).toEqual(
      request({ basePhotoId: "ai-white", format: "portrait" }),
    );
    expect((await usageLog()).map(({ taskId }) => taskId)).toEqual([
      "F5.sameShot",
      "F5.sameShot",
    ]);
  });

  it('"Anuluj" closes the failed photo of one kind: back to nothing, or to its version', async () => {
    await draftWithPhotos();
    fake.mode.ai = "down";
    await generate("thumb");
    await generate("use", { scene: "park" });
    const thumb = { ...TARGET, kind: "thumb" as const };

    await dismissPhotoError(anna, thumb);
    expect((await viewOf(anna, key("thumb"))).state).toBe("NONE");
    expect((await viewOf(anna, key("use"))).state).toBe("ERROR");

    fake.mode.ai = "ok";
    await generate("thumb");
    fake.mode.ai = "down";
    await generate("thumb");
    await dismissPhotoError(anna, thumb);
    expect(await viewOf(anna, key("thumb"))).toMatchObject({
      state: "PROPOSAL",
      current: 1,
    });
  });

  it("accepts a version once, as a private photo of the draft with the mark of AI (K10, K12)", async () => {
    await draftWithPhotos();
    await generate("thumb");
    const version = { ...TARGET, kind: "thumb" as const, n: 1 };
    const count = Object.keys(await photoDocuments()).length;

    const [first, again] = await Promise.all([
      acceptAiPhoto(anna, version),
      acceptAiPhoto(anna, version),
    ]);
    const later = await acceptAiPhoto(anna, version);

    expect([again.id, later.id]).toEqual([first.id, first.id]);
    expect(Object.keys(await photoDocuments())).toHaveLength(count + 1);
    // The fake answers PNG although JPEG was asked.
    const path = `drafts/${first.id}/versions/ai.png`;
    expect(first).toMatchObject({
      draftId: DRAFT,
      state: "ready",
      ai: { kind: "thumb", format: "square" },
      thumbPath: path,
      versionId: "ai",
      versions: [{ id: "ai", path, kind: "ai" }],
    });
    expect(first.rawPath).toBeUndefined();
    const file = adminStorage.bucket().file(path);
    expect(hasAiMetadata((await file.download())[0])).toBe(true);
    expect((await file.getMetadata())[0].contentType).toBe("image/png");

    // Not in the color yet, so nothing is marked.
    expect(await refusalOf(confirmAiPhoto(anna, version))).toMatchObject([
      "INVALID",
      expect.any(String),
    ]);
    expect((await viewOf(anna, key("thumb"))).accepted).toBeNull();
    await setPhotos("c-black", [first.id, "c-black-1"]);
    await confirmAiPhoto(anna, version);
    expect((await viewOf(anna, key("thumb"))).accepted).toMatchObject({
      n: 1,
      edited: false,
    });

    await setPhotos("c-black", ["c-black-1"]);
    await setPhotos("c-white", [first.id]);
    expect(await refusalOf(acceptAiPhoto(anna, version))).toEqual([
      "INVALID",
      "To zdjęcie jest już w innym kolorze.",
    ]);
  });

  it("proposes scenes from the previews of the chosen photos (K5)", async () => {
    await draftWithPhotos();
    const scenes = {
      scenes: ["Spacer po parku.", "Kawiarnia."],
      recommended: 1,
    };
    fake.aiOutput = scenes;

    const result = await suggestScenes(anna, {
      ...TARGET,
      photoIds: ["c-black-1"],
      shoe: "sneakersy damskie",
    });
    expect(await deliver(jobOf(result))).toBe(200);

    expect(
      (await viewOf(anna, scenesSubjectKey(DRAFT))).versions,
    ).toMatchObject([{ output: scenes }]);
    expect(JSON.stringify(fake.aiRequests[0].body)).toContain(
      Buffer.from("drafts/c-black-1/thumb.jpg").toString("base64"),
    );
  });
});
