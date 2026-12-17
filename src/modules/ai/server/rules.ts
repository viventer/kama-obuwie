import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { RestoreAiRulesInput, SaveAiRulesInput } from "../schemas";

/**
 * "Zapisz" (F12 spec §4.2, §6.2): one transaction writes `aiRules/{area}/versions/{n+1}` and the new `aiRules/{area}`,
 * with `changedFields` worked out here. `fields` must hold every field the area has in code, no more and no less.
 * Refusals, nothing written:
 * - `AppError("CONFLICT", CONFLICT_TEXT)`: the current version is newer than `baseVersion`. CONFLICT_TEXT is
 *   "Ktoś zapisał nowszą wersję (N, Imię Nazwisko, HH:MM). Skopiuj swoje zmiany i otwórz obszar ponownie." with the
 *   number, `updatedByName` and the time of the current version in Europe/Warsaw, formatted here.
 * - `AppError("INVALID", "Pole „<label>” ma N znaków, najwyżej 6000.")`: a field over `AI_RULES_FIELD_MAX`, the first
 *   one in the order of the page. N is `length.toLocaleString("pl-PL")`, as the counter of the page shows it.
 * - `AppError("INVALID", "Nieprawidłowe dane.")`: a field the area does not have, or a field of the area missing.
 * The same content saved again by the same person from the same base, when that save made version `baseVersion + 1`,
 * succeeds with that version instead of a conflict.
 */
export async function saveAiRules(
  _actor: Actor,
  _input: SaveAiRulesInput,
): Promise<{ version: number }> {
  throw new Error("not implemented");
}

/**
 * "Przywróć": saves the content of `version` (0 = the defaults from code) as a new version with `restoredFrom` and the
 * note "Przywrócono wersję N" or "Przywrócono wersję z kodu". A field the restored version lacks takes its default.
 * Refusals: the same CONFLICT as `saveAiRules` when the current version is newer than `baseVersion`, and
 * `AppError("NOT_FOUND", …)` for a version that does not exist.
 */
export async function restoreAiRules(
  _actor: Actor,
  _input: RestoreAiRulesInput,
): Promise<{ version: number }> {
  throw new Error("not implemented");
}
