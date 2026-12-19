import "server-only";

import { adminDB } from "@/server/firebase";
import { type AiRulesArea, AiRulesVersionSchema } from "./schemas";
import type { AiTaskRules } from "./types";

/** The rules a call uses: the version of the area (0 = defaults from code) and the value of every field of the task. */
export type LoadedRules = { version: number; values: Record<string, string> };

/** `aiRules/{area}`, the current version of an area. Its versions are in the subcollection `versions`. */
export const aiRulesDoc = (area: AiRulesArea) =>
  adminDB.collection("aiRules").doc(area);

const CurrentRulesSchema = AiRulesVersionSchema.pick({
  version: true,
  fields: true,
});

/**
 * Reads `aiRules/{area}` just before the model is called (F12 spec §7.2). Without the document: the defaults and version
 * 0. A field the document lacks takes its default; a field of the document the task does not know is left out. A failed
 * read throws: the job ends as an error, never with the defaults. So does a document that does not fit its schema.
 */
export async function loadRules(
  area: AiRulesArea,
  fields: AiTaskRules["fields"],
): Promise<LoadedRules> {
  const snapshot = await aiRulesDoc(area).get();
  const saved = snapshot.exists
    ? CurrentRulesSchema.parse(snapshot.data())
    : { version: 0, fields: {} as Record<string, string> };
  return {
    version: saved.version,
    values: Object.fromEntries(
      Object.entries(fields).map(([key, field]) => [
        key,
        saved.fields[key] ?? field.default,
      ]),
    ),
  };
}
