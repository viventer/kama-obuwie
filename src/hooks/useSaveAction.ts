import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";

const WARNINGS_DURATION_MS = 20_000;

/** `useRunAction` behind the page loader. It also shows the warnings of what failed after the save. */
export function useSaveAction() {
  const { showToast } = useToast();
  const run = useRunAction({ loading: true });

  return async <T extends { warnings: string[] }>(
    action: Promise<ActionResult<T>>,
  ): Promise<{ data: T; hasWarnings: boolean } | null> => {
    const result = await run(action);
    if (!result) return null;

    const { warnings } = result.data;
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
