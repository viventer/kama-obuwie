"use client";

import { useEffect, useState } from "react";
import { usePageEnvironment } from "@/modules/customer-service/components/page/environment";

const EVERY_MS = 60_000;

/**
 * "Anna ma otwarty ten wątek": tells the server that this thread is open, now and every minute while the tab is shown,
 * and returns the first name of someone else who has it open. Information, not a lock.
 */
export function useThreadOpened(
  threadId: string,
  initial: string | null,
): string | null {
  const { actions, isPreview } = usePageEnvironment();
  const [state, setState] = useState({ threadId, openedBy: initial });
  // Another thread starts from what the server said about it.
  if (state.threadId !== threadId) setState({ threadId, openedBy: initial });

  useEffect(() => {
    if (isPreview) return;
    let isCurrent = true;
    const mark = async () => {
      if (document.visibilityState !== "visible") return;
      const result = await actions
        .markThreadOpened({ threadId })
        .catch(() => null);
      if (isCurrent && result?.ok)
        setState({ threadId, openedBy: result.data.openedBy });
    };
    void mark();
    const timer = setInterval(mark, EVERY_MS);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [actions, isPreview, threadId]);

  return state.threadId === threadId ? state.openedBy : initial;
}
