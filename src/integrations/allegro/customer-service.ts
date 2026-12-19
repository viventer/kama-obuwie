import "server-only";

import type { z } from "zod";
import { AllegroError } from "./client";

// What messaging.ts and issues.ts share.

/** Both APIs exist only in the beta version, or have the fields we need only there. */
export const BETA_HEADERS = {
  Accept: "application/vnd.allegro.beta.v1+json",
  "Content-Type": "application/vnd.allegro.beta.v1+json",
};

/** The entries that fit the schema. One odd thread or message must not hide the others. */
export function readable<S extends z.ZodType>(
  schema: S,
  entries: unknown[],
): { items: z.output<S>[]; unreadable: number } {
  const items = entries.flatMap((entry) => {
    const { success, data } = schema.safeParse(entry);
    return success ? [data] : [];
  });
  return { items, unreadable: entries.length - items.length };
}

/** An answer that breaks off or cannot be read comes after the message was sent: it counts as no answer. */
export async function knownOutcome<T>(
  errorMessage: string,
  send: (errorMessage: string) => Promise<T>,
): Promise<T> {
  try {
    return await send(errorMessage);
  } catch (error) {
    if (error instanceof AllegroError) throw error;
    throw new AllegroError(`${errorMessage}: nieczytelna odpowiedź Allegro`, 0);
  }
}
