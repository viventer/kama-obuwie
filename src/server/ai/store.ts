/**
 * The only code that touches `aiProposals` in Firestore, `ai-proposals/` in Storage and `ai:job:*` in Redis
 * (spec §5.1, §5.3). Every change of a document is a transaction that checks `generating`.
 */
import "server-only";

import { AppError, logError } from "@/server/errors";
import { adminDB, adminStorage } from "@/server/firebase";
import { redis } from "@/server/redis";
import {
  type AiErrorReason,
  type AiFeature,
  type AiProposal,
  AiProposalSchema,
  type AiProposalVersion,
} from "./schemas";
import type { AiJob } from "./types";

type Generating = NonNullable<AiProposal["generating"]>;

export type NewVersion = Omit<
  AiProposalVersion,
  "n" | "imagePath" | "createdAt"
> & {
  image: { bytes: Uint8Array; mediaType: string } | null;
};

const MAX_VERSIONS = 10;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const proposals = () => adminDB.collection("aiProposals");

/** A stored document as the types say: versions saved before F12 have no `rulesVersion`. */
export function storedProposal(
  data: FirebaseFirestore.DocumentData | undefined,
): AiProposal | undefined {
  if (!data) return undefined;
  const proposal = data as AiProposal;
  return {
    ...proposal,
    versions: proposal.versions.map((version) => ({
      ...version,
      rulesVersion: version.rulesVersion ?? null,
    })),
  };
}

/** The generation in progress. Past its time it is a failed one. */
export function runningGeneration(
  proposal: AiProposal | null,
  now: Date,
): Generating | null {
  const generating = proposal?.generating;
  return generating && Date.parse(generating.expiresAt) > now.getTime()
    ? generating
    : null;
}

/**
 * One transaction on a document. `update` returns the new content, or null to leave the document as it is. Firestore may
 * run it again after a commit whose answer was lost, so `update` has to recognise its own change.
 */
async function change(
  subjectKey: string,
  update: (current: AiProposal | null) => AiProposal | null,
): Promise<void> {
  const ref = proposals().doc(subjectKey);
  await adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const next = update(storedProposal(snapshot.data()) ?? null);
    if (!next) return;
    const now = new Date();
    transaction.set(
      ref,
      AiProposalSchema.parse({
        ...next,
        updatedAt: now.toISOString(),
        expireAt: new Date(now.getTime() + RETENTION_MS),
      }),
    );
  });
}

/** What `cancelGenerating` puts back. `created`: the generation made the document, so it goes again. */
export type BeforeGenerating = Pick<AiProposal, "generating" | "error"> & {
  created?: boolean;
};

/** Marks the field as generating, unless it already generates and has not expired. */
export async function startGenerating(
  subjectKey: string,
  feature: AiFeature,
  generating: Generating,
): Promise<
  | { status: "started"; before: BeforeGenerating }
  | { status: "busy"; jobId: string }
> {
  let busy: string | null = null;
  let before: BeforeGenerating = { generating: null, error: null };
  await change(subjectKey, (current) => {
    busy = null;
    if (current?.generating?.jobId === generating.jobId) return null;
    const running = runningGeneration(current, new Date(generating.startedAt));
    if (running) {
      busy = running.jobId;
      return null;
    }
    before = current
      ? { generating: current.generating, error: current.error }
      : { generating: null, error: null, created: true };
    return {
      ...(current ?? emptyProposal(subjectKey, feature)),
      generating,
      error: null,
    };
  });
  return busy === null
    ? { status: "started", before }
    : { status: "busy", jobId: busy };
}

const emptyProposal = (
  subjectKey: string,
  feature: AiFeature,
): Omit<AiProposal, "generating" | "error"> => ({
  subjectKey,
  feature,
  versions: [],
  accepted: null,
  updatedAt: "",
  expireAt: new Date(0),
});

/** The message was not sent: the field goes back to what it was. */
export async function cancelGenerating(
  subjectKey: string,
  jobId: string,
  before: BeforeGenerating,
): Promise<void> {
  const { created, ...previous } = before;
  // A document left empty would count as asked for (`askedProposals`), and a feature would never start the field again.
  if (created) {
    const ref = proposals().doc(subjectKey);
    await adminDB.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const current = storedProposal(snapshot.data());
      if (current?.generating?.jobId === jobId && current.versions.length === 0)
        transaction.delete(ref);
    });
    return;
  }
  await change(subjectKey, (current) =>
    current?.generating?.jobId === jobId ? { ...current, ...previous } : null,
  );
}

/** Adds the version and returns its number, or null when the field no longer waits for this job. */
export async function saveVersion(
  subjectKey: string,
  jobId: string,
  { image, ...version }: NewVersion,
): Promise<number | null> {
  const [before] = await readProposals([subjectKey]);
  if (before?.generating?.jobId !== jobId) return null;
  // Only the job the field waits for adds versions, so the number cannot change before the transaction.
  const n = Math.max(0, ...before.versions.map((v) => v.n)) + 1;
  const imagePath = image
    ? `ai-proposals/${subjectKey}/${n}-${jobId}.${extensionOf(image.mediaType)}`
    : null;
  if (image && imagePath) {
    await bucketFile(imagePath).save(Buffer.from(image.bytes), {
      metadata: { contentType: image.mediaType },
    });
  }

  let saved = false;
  let removed: AiProposalVersion | undefined;
  // Set only by a run that found this job in `generating`, so together with `n` it tells our own commit from a version
  // of a newer job.
  let writtenAt: string | null = null;
  await change(subjectKey, (current) => {
    if (
      writtenAt !== null &&
      current?.versions.some((v) => v.n === n && v.createdAt === writtenAt)
    )
      return null;
    removed = undefined;
    saved = current?.generating?.jobId === jobId;
    if (!current || !saved) return null;
    // Here and not before the transaction: a version accepted in the meantime must stay older than this one.
    writtenAt = new Date().toISOString();
    const { versions, accepted } = current;
    removed =
      versions.length >= MAX_VERSIONS
        ? versions.find((v) => v.n !== accepted?.n)
        : undefined;
    return {
      ...current,
      generating: null,
      error: null,
      versions: [
        ...versions.filter((v) => v !== removed),
        {
          ...version,
          n,
          imagePath,
          createdAt: writtenAt,
          // Firestore refuses undefined, which an optional field of a schema may leave.
          output: JSON.parse(JSON.stringify(version.output ?? null)),
        },
      ],
    };
  });
  if (!saved && imagePath) await deleteImage(imagePath);
  if (removed?.imagePath) await deleteImage(removed.imagePath);
  return saved ? n : null;
}

/** False when the field no longer waits for this job. */
export async function saveError(
  subjectKey: string,
  jobId: string,
  reason: AiErrorReason,
): Promise<boolean> {
  const at = new Date().toISOString();
  let saved = false;
  await change(subjectKey, (current) => {
    if (current?.generating?.jobId === jobId) {
      saved = true;
      return { ...current, generating: null, error: { reason, at } };
    }
    saved = current?.error?.at === at && current.error.reason === reason;
    return null;
  });
  return saved;
}

/** AppError NOT_FOUND when the version is gone. */
export async function saveAccepted(
  subjectKey: string,
  accepted: NonNullable<AiProposal["accepted"]>,
): Promise<void> {
  await change(subjectKey, (current) => {
    if (!current?.versions.some((version) => version.n === accepted.n))
      throw versionNotFound();
    return {
      ...current,
      accepted,
      error: null,
      // An expired generation also shows as an error.
      generating: runningGeneration(current, new Date(accepted.at)),
    };
  });
}

/**
 * Closes an error, also a generation past its time. The state then follows the versions: NONE without any. A field
 * that generates or shows no error stays as it is.
 */
export async function clearError(subjectKey: string): Promise<void> {
  await change(subjectKey, (current) => {
    if (!current || runningGeneration(current, new Date())) return null;
    if (!current.generating && !current.error) return null;
    return { ...current, generating: null, error: null };
  });
}

export const versionNotFound = () =>
  new AppError("NOT_FOUND", "Tej wersji propozycji już nie ma.");

/** In the order of the keys, null for a field without proposals. */
export async function readProposals(
  subjectKeys: string[],
): Promise<Array<AiProposal | null>> {
  const unique = [...new Set(subjectKeys)];
  const snapshots = await adminDB.getAll(
    ...unique.map((key) => proposals().doc(key)),
  );
  const byKey = new Map(
    snapshots.map((snapshot) => [snapshot.id, storedProposal(snapshot.data())]),
  );
  return subjectKeys.map((key) => byKey.get(key) ?? null);
}

// ---------- Images ----------

/** The model may ignore the asked format (F5 asks for JPEG), so the file keeps the type it came with. */
function extensionOf(mediaType: string): string {
  if (mediaType === "image/jpeg") return "jpg";
  if (mediaType === "image/webp") return "webp";
  return "png";
}

const bucketFile = (path: string) => adminStorage.bucket().file(path);

export async function readImage(path: string): Promise<Uint8Array> {
  const [bytes] = await bucketFile(path).download();
  return bytes;
}

/** A file that stays is removed by the lifecycle rule of the bucket after 40 days. */
async function deleteImage(path: string): Promise<void> {
  try {
    await bucketFile(path).delete({ ignoreNotFound: true });
  } catch (error) {
    logError("ai.deleteImage", error);
  }
}

const HOUR_MS = 60 * 60 * 1000;

/** Valid for 1 to 2 hours. The end is a full hour, so the address stays the same between reads. */
export async function imageUrl(path: string, now: Date): Promise<string> {
  const [url] = await bucketFile(path).getSignedUrl({
    action: "read",
    expires: (Math.floor(now.getTime() / HOUR_MS) + 2) * HOUR_MS,
  });
  return url;
}

// ---------- Jobs ----------

const jobKey = (jobId: string) => `ai:job:${jobId}`;
const JOB_TTL_S = 10 * 60;

/** The input of the worker, kept for 10 minutes. */
export async function putJob(job: AiJob): Promise<void> {
  try {
    await redis.set(jobKey(job.jobId), JSON.stringify(job), { ex: JOB_TTL_S });
  } catch {
    // The message of a Redis error holds the whole command, here the input of the task, which F10 fills with a
    // conversation. It must not reach the log (spec D12).
    throw new Error("The AI job was not saved in Redis");
  }
}

/** GETDEL: only one delivery of the message gets the job. */
export async function takeJob(jobId: string): Promise<AiJob | null> {
  return redis.getdel<AiJob>(jobKey(jobId));
}
