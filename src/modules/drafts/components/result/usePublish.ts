"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/hooks/useToast";
import { useBackgroundActions } from "@/modules/background-actions/hooks/useBackgroundActions";
import type { RunOperation } from "@/modules/drafts/hooks/useDraftCard";
import type { DraftCardActions } from "@/modules/drafts/types";

/** The page shows the result of this action also when the draft is gone (`DraftGone`). */
export function rememberAction(actionId: string): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get("action") === actionId) return;
  url.searchParams.set("action", actionId);
  window.history.replaceState(null, "", url);
}

/**
 * "Wystaw" and "Wznów publikację". The id of the action is made here and stays until an answer says that it started:
 * a click after a lost answer sends the same one, so nothing is made twice (K35).
 */
export function usePublish({
  draftId,
  run,
  publishDraft,
}: {
  draftId: string;
  run: RunOperation;
  publishDraft: DraftCardActions["publishDraft"];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { refresh } = useBackgroundActions();
  const [actionId, setActionId] = useState(() => crypto.randomUUID());
  const [isSending, setIsSending] = useState(false);
  const [isReading, startReading] = useTransition();

  const publish = async () => {
    if (isSending || isReading) return;
    setIsSending(true);
    // Before the answer: it can get lost, or come when the draft is already gone.
    rememberAction(actionId);
    const answer = await run(`publish:${actionId}`, (basis) =>
      publishDraft({ ...basis, draftId, actionId }),
    ).finally(() => setIsSending(false));
    // Without an answer, or with a conflict, the card already says why.
    if (!answer) return;
    if (!answer.ok) {
      if (answer.reason !== "conflict") showToast(answer.message, "error");
      return;
    }
    for (const warning of answer.data.warnings)
      showToast(warning, "default", 12_000);
    setActionId(crypto.randomUUID());
    refresh({ now: true });
    startReading(() => router.refresh());
  };

  return { publish, isPublishing: isSending || isReading };
}
