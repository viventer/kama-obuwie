import "server-only";

import { AppError } from "@/server/errors";
import { readDocument } from "@/server/read-document";
import {
  CUSTOMER_THREADS_COLLECTION,
  type CustomerThread,
  CustomerThreadSchema,
} from "../schemas";

/** One thread from our database. AppError NOT_FOUND when it is gone (removed 90 days after it ended). */
export async function readThread(threadId: string): Promise<CustomerThread> {
  const thread = await readDocument<CustomerThread>(
    CUSTOMER_THREADS_COLLECTION,
    threadId,
    CustomerThreadSchema,
  );
  if (!thread)
    throw new AppError("NOT_FOUND", "Nie znaleziono wątku. Odśwież stronę.");
  return thread;
}
