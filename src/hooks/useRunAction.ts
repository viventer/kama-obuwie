import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";

/**
 * Awaits an action and shows its failure. Null means that it failed. `failed` says what, in Polish; without it the
 * message of the server stands alone. `loading` covers the page while the action runs, `noResponse` is the text for a
 * lost answer: the network, or a tab opened before a deployment.
 */
export function useRunAction({
  loading = false,
  noResponse = "Brak odpowiedzi serwera. Odśwież stronę i sprawdź wynik.",
}: {
  loading?: boolean;
  noResponse?: string;
} = {}) {
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();

  return async <T>(
    call: Promise<ActionResult<T>>,
    failed?: string,
  ): Promise<{ data: T } | null> => {
    if (loading) startLoading();
    const result = await call.catch(() => null);
    if (loading) stopLoading();
    if (!result) {
      showToast(noResponse, "error");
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
