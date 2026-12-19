import { useRef, useState } from "react";
import { useRunAction } from "@/hooks/useRunAction";
import { useSaveAction } from "@/hooks/useSaveAction";
import { getReturnDocumentLinkAction } from "@/modules/returns/actions";
import type { ReturnOperationResult } from "@/modules/returns/schemas";
import type { ActionResult } from "@/server/action";

/**
 * Runs one operation of the card at a time. Every button of the card is disabled while `pending` is set, and a second
 * click that comes before React draws that is dropped by `running`, so a payout is never sent twice from here.
 * `perform` is true when the operation was saved, also when a step after the save failed (that is a warning).
 */
export function useCardActions(returnId: string) {
  const save = useSaveAction();
  const run = useRunAction();
  const [pending, setPending] = useState<string | null>(null);
  const running = useRef(false);

  async function perform(
    key: string,
    call: () => Promise<ActionResult<ReturnOperationResult>>,
  ): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setPending(key);
    try {
      return Boolean(await save(call()));
    } finally {
      running.current = false;
      setPending(null);
    }
  }

  async function openDocument() {
    if (running.current) return;
    running.current = true;
    setPending("document");
    try {
      const result = await run(getReturnDocumentLinkAction({ returnId }));
      if (result) window.open(result.data, "_blank");
    } finally {
      running.current = false;
      setPending(null);
    }
  }

  return { pending, perform, openDocument };
}

export type CardActions = ReturnType<typeof useCardActions>;
