import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";

const WARNINGS_DURATION_MS = 20_000;

/**
 * Runs an action behind the page loader and shows its error, or the warnings of what failed after the save.
 * Returns null when nothing was saved or the server did not answer.
 */
export function useRunAction() {
  const { showToast } = useToast();
  const { startLoading, stopLoading } = useFullPageLoading();

  return async <T>(
    action: Promise<ActionResult<T>>,
  ): Promise<{ data: T; hasWarnings: boolean } | null> => {
    startLoading();
    const result = await action.catch(() => null);
    stopLoading();

    if (!result) {
      showToast(
        "Brak odpowiedzi serwera. Odśwież stronę i sprawdź, czy zmiany są zapisane.",
        "error",
      );
      return null;
    }
    if (!result.ok) {
      showToast(result.error.message, "error");
      return null;
    }
    const warnings = getWarnings(result.data);
    if (warnings.length > 0) {
      showToast(
        `Zapisano, ale nie wszystko się udało: ${warnings.join("; ")}`,
        "error",
        WARNINGS_DURATION_MS,
      );
    }
    return { data: result.data, hasWarnings: warnings.length > 0 };
  };
}

function getWarnings(data: unknown): string[] {
  return data && typeof data === "object" && "warnings" in data
    ? (data.warnings as string[])
    : [];
}
