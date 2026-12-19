/**
 * Browser Back does not fire `beforeunload` for a client navigation.
 * While a draft is unsaved the page pushes one extra history entry (same URL)
 * and treats popping that entry as "leave the page?". The history sheet pushes
 * its own entry on top, so Back still closes the sheet first.
 */

/** Key copied onto the sentinel entry. Next.js adds its own fields beside it. */
export const RULES_BACK_GUARD = "kamaAiRulesGuard";

export function isRulesBackGuard(state: unknown): boolean {
  if (typeof state !== "object" || state === null) return false;
  return (state as Record<string, unknown>)[RULES_BACK_GUARD] === true;
}

/**
 * Popping the sentinel while the draft is still dirty. `skipping` is our own
 * `history.back()` (the draft was saved, or the person already chose to leave).
 * A sheet entry on top is not the sentinel, so that Back is not this prompt.
 */
export function shouldConfirmRulesBack(input: {
  dirty: boolean;
  leftGuard: boolean;
  skipping: boolean;
}): boolean {
  return input.dirty && input.leftGuard && !input.skipping;
}

/**
 * Same-URL pops are the sentinel. Next.js would traverse them and reload the
 * page, dropping the draft before the confirm returns. A URL change is the
 * sheet or a real navigation and belongs to the router.
 */
export function shouldBlockRouterTraverse(input: {
  sameUrl: boolean;
  confirm: boolean;
  skipping: boolean;
}): boolean {
  return input.sameUrl && (input.confirm || input.skipping);
}

/** The version "Przywróć" will create: the page's latest, plus one. */
export function nextRulesVersion(latestVersion: number): number {
  return latestVersion + 1;
}

/** Versions newer than the one being restored; they stay in the history. */
export function versionsAfter(
  versions: readonly number[],
  restored: number,
): number[] {
  return versions.filter((version) => version > restored);
}
