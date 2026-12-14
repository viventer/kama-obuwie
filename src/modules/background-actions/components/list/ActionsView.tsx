"use client";

import { useSearchParams } from "next/navigation";
// Written by P1 (indicator): the single polling hook of the whole panel. The tab does not poll on its own.
import {
  useActionsPageOpen,
  useBackgroundActions,
} from "@/modules/background-actions/hooks/useBackgroundActions";
import ActionsScreen from "./ActionsScreen";

/**
 * The "Akcje w tle" tab: reads the state from the panel's polling hook and shows it. A link from the indicator or a
 * message points at an action with `?action=<id>`.
 */
export default function ActionsView() {
  const source = useBackgroundActions();
  // Tells the poll that this page shows the actions: reads every 5 s with the items, and no end-of-action messages.
  useActionsPageOpen();
  const focusActionId = useSearchParams().get("action") ?? undefined;
  return <ActionsScreen {...source} focusActionId={focusActionId} />;
}
