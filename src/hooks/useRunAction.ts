import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";

/** Awaits an action and shows its failure. Null means that it failed. `failed` says what, in Polish; without it the
 * message of the server stands alone. */
export function useRunAction() {
  const { showToast } = useToast();

  return async <T>(
    call: Promise<ActionResult<T>>,
    failed?: string,
  ): Promise<{ data: T } | null> => {
    const result = await call.catch(() => null);
    if (!result) {
      // The network, or a tab opened before a deployment.
      showToast(
        "Brak odpowiedzi serwera. Odśwież stronę i sprawdź wynik.",
        "error",
      );
      return null;
    }
    if (!result.ok) {
      const { code, message } = result.error;
      showToast(failed ? `${failed}: ${message} (${code})` : message, "error");
      return null;
    }
    return result;
  };
}
