import "server-only";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { requireUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { AppError, type ErrorCode, logError } from "@/server/errors";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode | "INTERNAL"; message: string } };

/** Builds a panel server action: session first, then the shape of the input, then `run`. `name` is for the log. */
export function createAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  run: (actor: Actor, input: z.output<S>) => Promise<T>,
) {
  return async (raw: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const actor = await requireUser();
      const parsed = schema.safeParse(raw);
      if (!parsed.success) throw new AppError("INVALID", "Nieprawidłowe dane.");
      return { ok: true, data: await run(actor, parsed.data) };
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound()
      if (error instanceof AppError) {
        return {
          ok: false,
          error: { code: error.code, message: error.message },
        };
      }
      logError(name, error);
      return {
        ok: false,
        error: {
          code: "INTERNAL",
          message: "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.",
        },
      };
    }
  };
}
