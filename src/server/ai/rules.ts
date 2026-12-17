import "server-only";

import type { AiRulesArea } from "./schemas";
import type { AiTaskRules } from "./types";

/** The rules a call uses: the version of the area (0 = defaults from code) and the value of every field of the task. */
export type LoadedRules = { version: number; values: Record<string, string> };

/**
 * Reads `aiRules/{area}` just before the model is called (F12 spec §7.2). Without the document: the defaults and version
 * 0. A field the document lacks takes its default; a field of the document the task does not know is left out. A failed
 * read throws: the job ends as an error, never with the defaults.
 */
export async function loadRules(
  _area: AiRulesArea,
  _fields: AiTaskRules["fields"],
): Promise<LoadedRules> {
  throw new Error("not implemented");
}
