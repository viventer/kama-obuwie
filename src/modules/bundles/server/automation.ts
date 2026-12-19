import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import type {
  AutomationRunInput,
  BundleAutomationView,
  SetBundleAutomationInput,
} from "../schemas";

// Wave 0: the signatures only.

const notBuilt = () => new Error("The bundle automation is not built yet");

/** Refuses while a run works. */
export async function setBundleAutomation(
  actor: Actor,
  _input: SetBundleAutomationInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw notBuilt();
}

/** "Uruchom teraz": queues the check of a run. Changes nothing on Allegro. Refuses while any work on bundles goes on. */
export async function startAutomationRun(
  actor: Actor,
): Promise<{ runId: string }> {
  authorize(actor, "panel.access");
  throw notBuilt();
}

/** Starts the publishing of the previewed run. Refuses a preview that is not current. A double click starts one action. */
export async function confirmAutomationRun(
  actor: Actor,
  _input: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw notBuilt();
}

/** Forgets the preview. The last result stays. Gone already: does nothing. */
export async function cancelAutomationRun(
  actor: Actor,
  _input: AutomationRunInput,
): Promise<void> {
  authorize(actor, "panel.access");
  throw notBuilt();
}

/** The automation part of the page. Does not call Allegro. A part that cannot be read is null. */
export async function getBundleAutomationView(
  actor: Actor,
): Promise<BundleAutomationView> {
  authorize(actor, "panel.access");
  throw notBuilt();
}
