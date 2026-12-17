import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { RestoreAiRulesInput, SaveAiRulesInput } from "../schemas";

/**
 * "Zapisz" (F12 spec §4.2, §6.2): one transaction writes `aiRules/{area}/versions/{n+1}` and the new `aiRules/{area}`.
 * AppError for a conflict (a newer version than `baseVersion`), a field over the limit or a field the area does not
 * have. The same content saved again by the same person from the same base succeeds with the version it made.
 */
export async function saveAiRules(
  _actor: Actor,
  _input: SaveAiRulesInput,
): Promise<{ version: number }> {
  throw new Error("not implemented");
}

/**
 * "Przywróć": saves the content of `version` (0 = the defaults from code) as a new version with `restoredFrom` and the
 * note "Przywrócono wersję N" or "Przywrócono wersję z kodu". AppError for a conflict or an unknown version.
 */
export async function restoreAiRules(
  _actor: Actor,
  _input: RestoreAiRulesInput,
): Promise<{ version: number }> {
  throw new Error("not implemented");
}
