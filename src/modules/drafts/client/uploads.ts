import type { ActionResult } from "@/server/action";
import {
  MAX_PHOTO_BYTES,
  type PhotoOwner,
  type PhotoType,
  PhotoTypeSchema,
  type StartUploads,
} from "../action-schemas";
import {
  confirmReplacementAction,
  confirmUploadsAction,
  startReplacementAction,
  startUploadsAction,
} from "../actions";
import type { AiPhoto } from "../schemas";
import type { DraftPhotoView, UploadTarget } from "../types";
import { takenAtOf } from "./exif";
import { createLimit } from "./limit";
import { prepareReplacement } from "./prepareReplacement";
import { thumbnailOf } from "./thumbnail";

/**
 * Files from the browser to Storage: an address from `startUploads` or `startReplacement`, a PUT with exactly its
 * headers, the confirmation. The import and the card ("Dodaj zdjęcia", "Podmień plikiem", "Wgraj gotowe") use only
 * these two functions. They call the actions themselves, read the time of the shot and make the thumbnail.
 *
 * Neither rejects: a failure is a state of its file, and one failed file does not stop the others. To try again call
 * the function with the same ids; what is done already is not sent twice.
 *
 * While something is being sent, closing the browser tab asks first. Leaving the page inside the panel stops nothing.
 */

export type UploadState =
  /** The photo has its document on the server and waits for its turn. A new photo is in no state before that. */
  | { kind: "waiting" }
  /** `progress` from 0 to 1. */
  | { kind: "sending"; progress: number }
  | { kind: "confirming" }
  /** Give the photo to `updatePhotos` of the card, then save its place in `photoIds`. */
  | { kind: "done"; photo: DraftPhotoView }
  /** Also a file of a wrong type or too big, before anything is sent. In Polish. */
  | { kind: "failed"; message: string };

export type UploadResult = Extract<UploadState, { kind: "done" | "failed" }>;

export type NewPhotoFile = {
  /** Of the new photo, made by the caller: `crypto.randomUUID()`. */
  id: string;
  file: File;
  /** "Wgraj gotowe". The format is set here from the picture: "pion" when it is higher than wide. */
  ai?: Pick<AiPhoto, "kind">;
};

/** Files sent at once, over all calls. */
const sending = createLimit(4);
/** An address lives 15 minutes. An older one is not tried. */
const MAX_ADDRESS_AGE_MS = 10 * 60_000;
/** How many addresses are taken again at once when a long queue has outlived them. */
const ADDRESS_BATCH = 20;
/** The limit of one request of `startUploads` and `confirmUploads`. */
const REQUEST_LIMIT = 100;
const PUT_TIMEOUT_MS = 10 * 60_000;

const NO_RESPONSE = "Brak połączenia z serwerem.";
const UNREADABLE = "Nie udało się odczytać zdjęcia.";
const NOT_SENT = "Nie udało się wysłać pliku.";
const NOT_ARRIVED = "Plik nie dotarł. Spróbuj ponownie.";
const CANCELLED = "Przerwano wgrywanie.";

/** Photos whose files are in Storage but not confirmed yet: trying again confirms them without sending. */
const sent = new Set<string>();
const cancelled = new Set<string>();
const requests = new Map<string, XMLHttpRequest>();

/** Stops sending these photos, because their import or draft is being deleted. Trying again sends them after all. */
export function cancelUploads(ids: string[]): void {
  for (const id of ids) {
    cancelled.add(id);
    requests.get(id)?.abort();
  }
}

type Details = StartUploads["photos"][number];

type Job = {
  id: string;
  file: File;
  details: Details;
  /** Null targets: confirmed before, nothing to send. */
  targets: { file: UploadTarget | null; thumb: UploadTarget | null } | null;
  takenAt: number;
  onChange(state: UploadState): void;
};

/** New photos of an import or a draft. The results are by photo id. `onChange` gets every state, also the last one. */
export function uploadPhotos({
  owner,
  files,
  onChange,
}: {
  owner: PhotoOwner;
  files: NewPhotoFile[];
  onChange(id: string, state: UploadState): void;
}): Promise<Record<string, UploadResult>> {
  return guarded(async () => {
    const results: Record<string, UploadResult> = {};
    const finish = (id: string, result: UploadResult) => {
      results[id] = result;
      onChange(id, result);
    };

    const prepared = await Promise.all(
      files.map(async ({ id, file, ai }): Promise<Job | null> => {
        cancelled.delete(id);
        const type = typeOf(file);
        if (typeof type !== "string") {
          finish(id, type);
          return null;
        }
        try {
          return {
            id,
            file,
            details: {
              id,
              fileName: file.name.slice(-200) || "zdjęcie",
              takenAt: await takenAtOf(file),
              contentType: type,
              size: file.size,
              ...(ai ? { ai: await withFormat(ai, file) } : {}),
            },
            targets: null,
            takenAt: 0,
            onChange: (state) => onChange(id, state),
          };
        } catch {
          finish(id, failed(UNREADABLE));
          return null;
        }
      }),
    );

    const registered: Job[] = [];
    for (const batch of batches(
      prepared.filter((job) => job !== null),
      REQUEST_LIMIT,
    )) {
      const refusal = await register(owner, batch);
      for (const job of batch) {
        if (refusal) finish(job.id, failed(refusal));
        else {
          registered.push(job);
          job.onChange({ kind: "waiting" });
        }
      }
    }

    for (const batch of batches(registered, ADDRESS_BATCH)) {
      // A refusal is left to each file, which asks once more for itself.
      if (batch.some(isStale)) await register(owner, batch);
      await Promise.all(
        batch.map(async (job) => {
          const result = await sending(() => send(owner, job)).catch(() =>
            failed(NOT_SENT),
          );
          finish(job.id, result);
        }),
      );
    }
    return results;
  });
}

/** "Podmień plikiem": a new version of one photo. `versionId` is made by the caller, as above. */
export function replacePhoto({
  photoId,
  versionId,
  file,
  onChange,
}: {
  photoId: string;
  versionId: string;
  file: File;
  onChange(state: UploadState): void;
}): Promise<UploadResult> {
  return guarded(async () => {
    const finish = (result: UploadResult) => {
      onChange(result);
      return result;
    };
    // Also refuses a broken file, which would become the photo of the offer. "Spróbuj ponownie" prepares the same file
    // again and sends it again, so a confirmation never meets an older one.
    const prepared = await prepareReplacement(file);
    if (prepared.kind === "refused") return finish(failed(prepared.message));
    const contentType = typeOf(prepared.file);
    if (typeof contentType !== "string") return finish(contentType);
    onChange({ kind: "waiting" });
    const input = { photoId, versionId, contentType };

    const result = await sending(async (): Promise<UploadResult> => {
      for (let attempt = 1; ; attempt++) {
        const start = await ask(
          startReplacementAction({ ...input, size: prepared.file.size }),
        );
        if (!start.ok) return failed(start.error.message);
        // The photo has this version already.
        if (!start.data) break;
        try {
          await put(photoId, start.data, prepared.file, (progress) =>
            onChange({ kind: "sending", progress }),
          );
          break;
        } catch {
          if (attempt === 2) return failed(NOT_SENT);
        }
      }
      onChange({ kind: "confirming" });
      const confirmed = await ask(confirmReplacementAction(input));
      return confirmed.ok
        ? { kind: "done", photo: confirmed.data }
        : failed(confirmed.error.message);
    }).catch(() => failed(NOT_SENT));
    return finish(result);
  });
}

async function send(owner: PhotoOwner, job: Job): Promise<UploadResult> {
  if (cancelled.has(job.id)) return failed(CANCELLED);
  if (!sent.has(job.id) && job.targets?.file) {
    let thumb: Blob;
    try {
      thumb = (await thumbnailOf(job.file)).blob;
    } catch {
      return failed(UNREADABLE);
    }
    // A second attempt with new addresses: they expire, and connections break.
    for (let attempt = 1; ; attempt++) {
      if (attempt === 2 || isStale(job)) {
        const refusal = await register(owner, [job]);
        if (refusal) return failed(refusal);
      }
      const { file: fileTarget, thumb: thumbTarget } = job.targets;
      if (!fileTarget || !thumbTarget) break;
      try {
        job.onChange({ kind: "sending", progress: 0 });
        await put(job.id, thumbTarget, thumb);
        await put(job.id, fileTarget, job.file, (progress) =>
          job.onChange({ kind: "sending", progress }),
        );
        sent.add(job.id);
        break;
      } catch {
        if (cancelled.has(job.id)) return failed(CANCELLED);
        if (attempt === 2) return failed(NOT_SENT);
      }
    }
  }
  job.onChange({ kind: "confirming" });
  return confirm(job.id);
}

/** Takes new addresses, and makes the documents of photos that have none. The message of a refusal, else null. */
async function register(
  owner: PhotoOwner,
  jobs: Job[],
): Promise<string | null> {
  const takenAt = Date.now();
  const answer = await ask(
    startUploadsAction({ owner, photos: jobs.map(({ details }) => details) }),
  );
  if (!answer.ok) return answer.error.message;
  const byId = new Map(answer.data.map((upload) => [upload.photoId, upload]));
  for (const job of jobs) {
    const upload = byId.get(job.id);
    if (!upload) return NOT_SENT;
    job.targets = { file: upload.file, thumb: upload.thumb };
    job.takenAt = takenAt;
  }
  return null;
}

const isStale = (job: Job) =>
  Boolean(job.targets?.file) &&
  !sent.has(job.id) &&
  Date.now() - job.takenAt > MAX_ADDRESS_AGE_MS;

const toConfirm: Array<{ id: string; resolve(result: UploadResult): void }> =
  [];
let isConfirming = false;

/** One request at a time: files that arrive meanwhile are confirmed together by the next one. */
function confirm(id: string): Promise<UploadResult> {
  return new Promise((resolve) => {
    toConfirm.push({ id, resolve });
    if (!isConfirming) void confirmWaiting();
  });
}

async function confirmWaiting(): Promise<void> {
  isConfirming = true;
  while (toConfirm.length > 0) {
    const batch = toConfirm.splice(0, REQUEST_LIMIT);
    const answer = await ask(
      confirmUploadsAction({ photoIds: batch.map(({ id }) => id) }),
    );
    for (const { id, resolve } of batch) {
      if (!answer.ok) {
        resolve(failed(answer.error.message));
        continue;
      }
      const photo = answer.data.photos.find((view) => view.id === id);
      // Missing: it has to be sent again, so it does not count as sent any more.
      sent.delete(id);
      resolve(photo ? { kind: "done", photo } : failed(NOT_ARRIVED));
    }
  }
  isConfirming = false;
}

/** `fetch` does not tell the progress of an upload. Sends exactly the headers of the address: they are signed. */
function put(
  id: string,
  target: UploadTarget,
  body: Blob,
  onProgress?: (progress: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (cancelled.has(id)) return reject(new Error(CANCELLED));
    const request = new XMLHttpRequest();
    requests.set(id, request);
    request.open("PUT", target.url);
    for (const [name, value] of Object.entries(target.headers))
      request.setRequestHeader(name, value);
    request.timeout = PUT_TIMEOUT_MS;
    let shown = 0;
    if (onProgress)
      request.upload.onprogress = ({ loaded, total }) => {
        // Every 5%, so a screen with many photos is not drawn again all the time.
        if (!total || loaded / total - shown < 0.05) return;
        shown = loaded / total;
        onProgress(shown);
      };
    request.onloadend = () => {
      requests.delete(id);
      // Status 0: no answer, a timeout or `abort`.
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error(`PUT ${request.status}`));
    };
    request.send(body);
  });
}

async function ask<T>(
  call: Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  return call.catch(() => ({
    ok: false as const,
    error: { code: "INTERNAL" as const, message: NO_RESPONSE },
  }));
}

const failed = (message: string): UploadResult => ({ kind: "failed", message });

/** The type of the file, or why it is refused before anything is sent. */
export function typeOf(
  file: Pick<File, "type" | "size">,
): PhotoType | Extract<UploadState, { kind: "failed" }> {
  const type = PhotoTypeSchema.safeParse(file.type);
  if (type.success && file.size > 0 && file.size <= MAX_PHOTO_BYTES)
    return type.data;
  return {
    kind: "failed",
    message: "Przyjmujemy JPEG, PNG albo WebP, do 30 MB.",
  };
}

async function withFormat(
  { kind }: Pick<AiPhoto, "kind">,
  file: File,
): Promise<AiPhoto> {
  const { width, height } = await thumbnailOf(file);
  return { kind, format: height > width ? "portrait" : "square" };
}

function batches<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

let working = 0;
const warn = (event: BeforeUnloadEvent) => event.preventDefault();

/** Closing the tab during an upload asks first: the files would be lost. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  if (working === 0) window.addEventListener("beforeunload", warn);
  working += 1;
  try {
    return await work();
  } finally {
    working -= 1;
    if (working === 0) window.removeEventListener("beforeunload", warn);
  }
}
