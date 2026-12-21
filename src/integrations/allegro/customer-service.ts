import "server-only";

import type { z } from "zod";
import { AppError } from "@/server/errors";
import { AllegroError, type AllegroRequest, allegroRequest } from "./client";

// What the clients of customer service share: messaging.ts, issues.ts, refunds.ts and tracking.ts.

/** Both APIs exist only in the beta version, or have the fields we need only there. */
export const BETA_HEADERS = {
  Accept: "application/vnd.allegro.beta.v1+json",
  "Content-Type": "application/vnd.allegro.beta.v1+json",
};

const unreadableAnswer = (errorMessage: string) =>
  new AllegroError(`${errorMessage}: nieczytelna odpowiedź Allegro`, 0);

/** A read. An answer that does not fit the schema is an `AllegroError` like no answer at all, never a `ZodError`. */
export async function readAllegro<S extends z.ZodType>(
  schema: S,
  request: AllegroRequest,
): Promise<z.output<S>> {
  try {
    return schema.parse(await allegroRequest<unknown>(request));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw unreadableAnswer(request.errorMessage);
  }
}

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

/**
 * An answer that breaks off or cannot be read comes after the message was sent: an `AllegroError` with status 0, the
 * outcome is unknown. Every other `AppError` that is not an `AllegroError` (a refused token) means that nothing was sent.
 */
export async function knownOutcome<T>(
  errorMessage: string,
  send: (errorMessage: string) => Promise<T>,
): Promise<T> {
  try {
    return await send(errorMessage);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw unreadableAnswer(errorMessage);
  }
}
