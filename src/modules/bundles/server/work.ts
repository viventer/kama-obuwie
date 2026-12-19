import "server-only";

import { getActiveItems } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import {
  CHECK_ITEM_KEY,
  CHECK_OPERATION_TYPE,
  isAutomationAction,
  PUBLISH_OPERATION_TYPE,
} from "../schemas";
import { isChecking } from "./automation-store";

export type Work = {
  /** A run of the automation reads Allegro or waits in the queue for it. */
  checking: boolean;
  /** "Przygotuj propozycje" works. */
  manualCheck: boolean;
  /** Item key → action id of every part being published. */
  parts: Record<string, string>;
};

/** What works on bundles now. The lock of the run first: it goes only after the publishing of the run has started. */
export async function readWork(): Promise<Work> {
  const checking = await isChecking();
  const [checks, parts] = await Promise.all([
    getActiveItems(CHECK_OPERATION_TYPE),
    getActiveItems(PUBLISH_OPERATION_TYPE),
  ]);
  return { checking, manualCheck: CHECK_ITEM_KEY in checks, parts };
}

export const runWorks = ({ checking, parts }: Work): boolean =>
  checking || Object.values(parts).some(isAutomationAction);

/** The switch and the manual work wait for the end of a run. */
export async function refuseDuringRun(): Promise<void> {
  if (runWorks(await readWork()))
    throw new AppError(
      "CONFLICT",
      "Trwa przebieg automatu zestawów. Poczekaj na koniec.",
    );
}
