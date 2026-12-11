import "server-only";

import type { z } from "zod";
import { getDocumentFromAdminDB } from "@/firebase/getters";

const reported = new Set<string>();

/**
 * Reads one document and returns it unchanged, with its id. The schema only reports drift: each field path that does
 * not match is logged once per process, without values. Old documents miss fields, so `T` has to mark them optional.
 */
export async function readDocument<T>(
  collection: string,
  id: string,
  schema: z.ZodType,
): Promise<T | null> {
  const { data } = await getDocumentFromAdminDB<T>(collection, id);
  if (!data) return null;

  const { error } = schema.safeParse(data);
  for (const issue of error?.issues ?? []) {
    const path = issue.path
      .map((key) => (typeof key === "number" ? "*" : String(key)))
      .join(".");
    const field = `${collection}: ${path}`;
    if (reported.has(field)) continue;
    reported.add(field);
    console.warn(`Document does not match its schema, ${field}`);
  }
  return data;
}
