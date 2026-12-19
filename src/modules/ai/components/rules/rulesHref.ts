/** The history sheet follows the address, so the browser's back button closes it. */
export type RulesHistoryMode = "closed" | "list" | "compare";

export const RULES_PATH = "/admin-panel/settings/ai-rules";

/** Address of one area. `history` opens the side panel; `version` asks for a comparison. */
export function rulesHref(
  area: string,
  history?: { version?: number },
): string {
  const params = new URLSearchParams();
  params.set("area", area);
  if (history) {
    params.set("history", "1");
    if (history.version !== undefined) {
      params.set("version", String(history.version));
    }
  }
  return `${RULES_PATH}?${params.toString()}`;
}

/**
 * `?history=1` is the list. `version` (including 0) is the comparison.
 * A version that is not a whole number is refused before the query.
 */
export function rulesHistoryRequest(
  history: string | undefined,
  version: string | undefined,
): { mode: RulesHistoryMode; version?: number; invalidVersion: boolean } {
  if (history !== "1" && version === undefined) {
    return { mode: "closed", invalidVersion: false };
  }
  if (version === undefined) return { mode: "list", invalidVersion: false };
  if (!/^\d+$/.test(version)) {
    return { mode: "compare", invalidVersion: true };
  }
  return {
    mode: "compare",
    version: Number(version),
    invalidVersion: false,
  };
}
