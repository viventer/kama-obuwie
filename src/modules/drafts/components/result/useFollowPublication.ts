import { useRouter } from "next/navigation";
import { useContext, useEffect } from "react";
import { BackgroundActionsContext } from "@/modules/background-actions/hooks/useBackgroundActions";
import type { DraftPublicationView } from "@/modules/drafts/types";
import type { ActionSummary } from "@/server/background-actions/types";
import { rememberAction } from "./usePublish";

/** The draft goes in the same job that ends the action. Later than this, closing it has failed. */
export const CLOSING_MS = 60_000;

/** Not the numbers of a running action: they change all the time. */
const stageOf = ({ state, counts }: ActionSummary) =>
  state === "running" ? state : `${state} ${JSON.stringify(counts)}`;

/**
 * Reads the card again when its publication has moved on, whatever stage is open: what exists, and so what can be
 * changed, comes with the page.
 */
export function useFollowPublication(
  publication: DraftPublicationView | null,
): void {
  const router = useRouter();
  const actions = useContext(BackgroundActionsContext);
  const known = publication?.action;
  const actionId = known?.id;
  // The poll is newer than the page, but it does not have an action that has just started.
  const live = actions?.data?.actions.find(({ id }) => id === actionId);
  // "Ponów" of one item of many ends in the same state with other numbers.
  const liveStage = live && stageOf(live);
  const isOlder = Boolean(known && liveStage && liveStage !== stageOf(known));
  useEffect(() => {
    if (isOlder) router.refresh();
  }, [isOlder, liveStage, router]);
  useEffect(() => {
    if (!actionId) return;
    // Next starts to follow `replaceState` in an effect that runs after this one, and forgets an earlier change of the
    // address at the next refresh.
    const timer = setTimeout(() => rememberAction(actionId));
    return () => clearTimeout(timer);
  }, [actionId]);

  const ended = live ?? known;
  const isDone = ended?.state === "succeeded";
  const finishedAt = ended?.finishedAt ?? 0;
  useEffect(() => {
    if (!isDone) return;
    const left = Math.max(0, finishedAt + CLOSING_MS - Date.now());
    const timer = setTimeout(() => router.refresh(), left);
    return () => clearTimeout(timer);
  }, [isDone, finishedAt, router]);
}
