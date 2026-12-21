import "server-only";

import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readDocument } from "@/server/read-document";
import {
  CUSTOMER_THREADS_COLLECTION,
  type CustomerThread,
  CustomerThreadSchema,
  type ThreadTab,
} from "../schemas";
import { OPEN_STATES, type SavedThread } from "./queue";

const notFound = () =>
  new AppError("NOT_FOUND", "Nie znaleziono wątku. Odśwież stronę.");

/** One thread from our database. AppError NOT_FOUND when it is gone (removed 90 days after it ended). */
export async function readThread(threadId: string): Promise<CustomerThread> {
  const thread = await readDocument<CustomerThread>(
    CUSTOMER_THREADS_COLLECTION,
    threadId,
    CustomerThreadSchema,
  );
  if (!thread) throw notFound();
  return thread;
}

export const readOpenThreads = (): Promise<SavedThread[]> =>
  getDocumentsFromAdminDB<CustomerThread>(CUSTOMER_THREADS_COLLECTION, (ref) =>
    ref.where("state", "in", [...OPEN_STATES]),
  );

/** All that are kept, so finished ones from about 90 days. */
export const readTabThreads = (tab: ThreadTab): Promise<SavedThread[]> =>
  getDocumentsFromAdminDB<CustomerThread>(CUSTOMER_THREADS_COLLECTION, (ref) =>
    ref.where("tab", "==", tab),
  );

/** The saved ones among these, by id. */
export async function readThreadsById(
  ids: string[],
): Promise<Map<string, CustomerThread>> {
  if (ids.length === 0) return new Map();
  const collection = adminDB.collection(CUSTOMER_THREADS_COLLECTION);
  const found = await adminDB.getAll(...ids.map((id) => collection.doc(id)));
  return new Map(
    found.flatMap((doc) =>
      doc.exists ? [[doc.id, doc.data() as CustomerThread]] : [],
    ),
  );
}

/**
 * Reads and writes a thread in one transaction: the sync and several people work on the same thread, so a state is never
 * written from an older reading of ours. `change` gets null for a new thread and returns null to write nothing. It may
 * run more than once.
 */
export async function writeThread(
  threadId: string,
  change: (saved: CustomerThread | null) => CustomerThread | null,
): Promise<void> {
  const ref = adminDB.collection(CUSTOMER_THREADS_COLLECTION).doc(threadId);
  await adminDB.runTransaction(async (transaction) => {
    const saved = (await transaction.get(ref)).data() as
      | CustomerThread
      | undefined;
    const next = change(saved ?? null);
    if (next)
      transaction.set(
        ref,
        CustomerThreadSchema.parse({
          ...next,
          updatedAt: new Date().toISOString(),
        }),
      );
  });
}

/** Changes some fields of a saved thread. `change` may throw an AppError to refuse. */
export async function changeThread(
  threadId: string,
  change: (thread: CustomerThread) => Partial<CustomerThread> | null,
): Promise<void> {
  await writeThread(threadId, (saved) => {
    if (!saved) throw notFound();
    const fields = change(saved);
    return fields && { ...saved, ...fields };
  });
}

/** Removes finished threads that nobody has written in or changed since `before`. */
export async function removeFinishedThreads(before: Date): Promise<number> {
  const limit = before.toISOString();
  const old = await adminDB
    .collection(CUSTOMER_THREADS_COLLECTION)
    .where("updatedAt", "<", limit)
    .get();
  const finished = old.docs.filter((doc) => {
    const { state, lastMessageAt } = doc.data() as CustomerThread;
    return (
      !(OPEN_STATES as readonly string[]).includes(state) &&
      lastMessageAt < limit
    );
  });
  for (let start = 0; start < finished.length; start += 400) {
    const batch = adminDB.batch();
    // The precondition: a thread that changed a moment ago stays, and the next day removes the rest.
    for (const doc of finished.slice(start, start + 400))
      batch.delete(doc.ref, { lastUpdateTime: doc.updateTime });
    await batch.commit();
  }
  return finished.length;
}
