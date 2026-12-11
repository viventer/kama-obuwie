import type { ActionResult } from "@/server/action";

/** Runs an action. A call that did not reach the server (network, an old tab after a deploy) becomes a failed result. */
export async function callAction<T>(
  call: Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  return call.catch(() => ({
    ok: false as const,
    error: {
      code: "INTERNAL" as const,
      message: "Brak odpowiedzi serwera. Odśwież stronę i spróbuj ponownie.",
    },
  }));
}
