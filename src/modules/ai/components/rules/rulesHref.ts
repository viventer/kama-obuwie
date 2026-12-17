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
  return `/admin-panel/settings/ai-rules?${params.toString()}`;
}
