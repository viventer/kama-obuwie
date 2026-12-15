import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  type PromotionColour,
  PromotionColourSchema,
  type RenewalWarning,
  RenewalWarningSchema,
} from "../schemas";

/**
 * The data of the highlights page, read from Allegro by a refresh. A complete set is many documents:
 *
 * - `<setId>_<n>`: a part, `{ setId, index, colours }`. `colours` is the JSON text of `PromotionColour[]`, so the size
 *   in bytes is known exactly and stays under the 1 MiB limit of a document.
 * - `current`: the pointer. Written LAST, in one transaction, so a reader sees either the previous set or this one
 *   whole, never parts of two sets.
 *
 * The two previous sets stay for readers that started before the swap; older ones are deleted after it.
 */
export const SNAPSHOTS_COLLECTION = "promotionSnapshots";
const POINTER_ID = "current";
/** A part holds at most this many bytes of JSON. The limit of a document is 1 048 576 bytes. */
const PART_BYTES = 900_000;
const KEPT_PREVIOUS_SETS = 2;

const PointerSchema = z.object({
  setId: z.string(),
  /** The moment BEFORE the first read from Allegro. */
  fetchedAt: z.iso.datetime({ offset: true }),
  parts: z.number().int().min(1),
  /** Newest first, at most two. */
  previousSetIds: z.array(z.string()).max(KEPT_PREVIOUS_SETS),
  billingAccess: z.boolean(),
  /** Running highlights that Allegro renews for money, found by the refresh. */
  renewals: z.array(RenewalWarningSchema),
  /** For diagnosis: active Allegro offers, and those we could not connect to a colour. */
  activeOffers: z.number().int().min(0),
  unlinkedOffers: z.number().int().min(0),
});
type Pointer = z.infer<typeof PointerSchema>;

const PartSchema = z.object({
  setId: z.string(),
  index: z.number().int().min(0),
  colours: z.string(),
});

export type Snapshot = {
  fetchedAt: string;
  colours: PromotionColour[];
  renewals: RenewalWarning[];
  billingAccess: boolean;
};

const partId = (setId: string, index: number) => `${setId}_${index}`;

/** Splits by the size of the JSON in bytes. A colour is never cut. */
function splitIntoParts(colours: PromotionColour[]): string[] {
  const parts: string[] = [];
  let current: string[] = [];
  let bytes = 2;
  for (const colour of colours) {
    const json = JSON.stringify(colour);
    const size = Buffer.byteLength(json) + 1;
    if (current.length > 0 && bytes + size > PART_BYTES) {
      parts.push(`[${current.join(",")}]`);
      current = [];
      bytes = 2;
    }
    current.push(json);
    bytes += size;
  }
  parts.push(`[${current.join(",")}]`);
  return parts;
}

/**
 * Saves a complete set and makes it the current one. Returns false, and leaves the previous set, when `stillOwner` says
 * the run lost its lock or when a set with a later `fetchedAt` is already current: a run that outlived its lock must not
 * replace the data of the run that came after it.
 */
export async function saveSnapshot(
  input: {
    fetchedAt: Date;
    colours: PromotionColour[];
    renewals: RenewalWarning[];
    billingAccess: boolean;
    activeOffers: number;
    unlinkedOffers: number;
  },
  stillOwner: () => Promise<boolean>,
): Promise<boolean> {
  // Checked on write: what the page reads is always a valid set.
  const colours = z.array(PromotionColourSchema).parse(input.colours);
  const parts = splitIntoParts(colours);
  const setId = randomUUID();
  const collection = adminDB.collection(SNAPSHOTS_COLLECTION);

  try {
    await Promise.all(
      parts.map((json, index) =>
        collection
          .doc(partId(setId, index))
          .set(PartSchema.parse({ setId, index, colours: json })),
      ),
    );
    if (!(await stillOwner())) {
      await deleteSets([setId]);
      return false;
    }

    const pointerRef = collection.doc(POINTER_ID);
    const swapped = await adminDB.runTransaction(async (tx) => {
      const snap = await tx.get(pointerRef);
      const previous = snap.exists
        ? PointerSchema.safeParse(snap.data())
        : null;
      if (
        previous?.success &&
        Date.parse(previous.data.fetchedAt) >= input.fetchedAt.getTime()
      ) {
        return null;
      }
      const pointer: Pointer = PointerSchema.parse({
        setId,
        fetchedAt: input.fetchedAt.toISOString(),
        parts: parts.length,
        previousSetIds: previous?.success
          ? [previous.data.setId, ...previous.data.previousSetIds].slice(
              0,
              KEPT_PREVIOUS_SETS,
            )
          : [],
        billingAccess: input.billingAccess,
        renewals: input.renewals,
        activeOffers: input.activeOffers,
        unlinkedOffers: input.unlinkedOffers,
      });
      tx.set(pointerRef, pointer);
      return pointer;
    });
    if (!swapped) {
      await deleteSets([setId]);
      return false;
    }
    await deleteSetsExcept([swapped.setId, ...swapped.previousSetIds]);
    return true;
  } catch (error) {
    // Parts of a set that never became current. A failed cleanup only leaves unused documents.
    await deleteSets([setId]).catch(() => undefined);
    throw error;
  }
}

/** The current set, or null when there is none yet or it cannot be read whole. Never partial. */
export async function readSnapshot(): Promise<Snapshot | null> {
  const collection = adminDB.collection(SNAPSHOTS_COLLECTION);
  // A second try: a swap and a cleanup of the oldest set can fall between reading the pointer and the parts.
  for (let attempt = 0; attempt < 2; attempt++) {
    const pointerSnap = await collection.doc(POINTER_ID).get();
    if (!pointerSnap.exists) return null;
    const pointer = PointerSchema.safeParse(pointerSnap.data());
    if (!pointer.success) {
      logError("promotions.readSnapshot", new Error("Invalid pointer"));
      return null;
    }
    const { setId, parts, fetchedAt, renewals, billingAccess } = pointer.data;
    const snaps = await adminDB.getAll(
      ...Array.from({ length: parts }, (_, i) =>
        collection.doc(partId(setId, i)),
      ),
    );
    if (!snaps.every((snap) => snap.exists)) continue;

    const colours = z
      .array(PromotionColourSchema)
      .safeParse(
        snaps.flatMap((snap) =>
          JSON.parse(PartSchema.parse(snap.data()).colours),
        ),
      );
    if (!colours.success) {
      logError("promotions.readSnapshot", new Error("Invalid colours"));
      return null;
    }
    return { fetchedAt, colours: colours.data, renewals, billingAccess };
  }
  logError("promotions.readSnapshot", new Error("Missing part of a set"));
  return null;
}

async function deleteSets(setIds: string[]): Promise<void> {
  await deleteWhere((id) => setIds.includes(setIdOf(id)));
}

async function deleteSetsExcept(setIds: string[]): Promise<void> {
  try {
    await deleteWhere((id) => !setIds.includes(setIdOf(id)));
  } catch (error) {
    // The data is valid without the cleanup; the next refresh repeats it.
    logError("promotions.cleanupSnapshots", error);
  }
}

const setIdOf = (documentId: string) =>
  documentId.slice(0, documentId.lastIndexOf("_"));

/** Deletes the parts for which `shouldDelete` says so; the pointer is never deleted. */
async function deleteWhere(shouldDelete: (id: string) => boolean) {
  const refs = await adminDB.collection(SNAPSHOTS_COLLECTION).listDocuments();
  const writer = adminDB.bulkWriter();
  for (const ref of refs) {
    if (ref.id === POINTER_ID || !shouldDelete(ref.id)) continue;
    writer
      .delete(ref)
      .catch((error: unknown) => logError("promotions.deleteSnapshot", error));
  }
  await writer.close();
}
