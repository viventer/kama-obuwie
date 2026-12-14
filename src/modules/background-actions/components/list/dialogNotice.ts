import { clock } from "@/modules/background-actions/format";
import type { ActionItem } from "@/server/background-actions/types";
import { CASES, isActive } from "./status";

/**
 * Why an open decision window can no longer be used, or undefined while it can (K18). The window stays open when the
 * item changes in the background, so the typed text and the focus stay too; this says what happened instead.
 * `live` is the item as the last read shows it, undefined when the read does not carry it.
 */
export function decisionNotice(
  live: ActionItem | undefined,
  viewerId: string,
  itemsKnown: boolean,
): string | undefined {
  if (!live)
    return itemsKnown ? "Tego elementu nie ma już na liście." : undefined;
  if (live.state === "needs_check") {
    const deciding = live.claimedBy;
    return deciding && deciding.id !== viewerId
      ? `${deciding.name} już to załatwia. Poczekaj na wynik albo zamknij okno.`
      : undefined;
  }
  if (live.confirmedBy && live.confirmedAt)
    return `To już załatwione: ${live.confirmedBy.name}, ${clock(live.confirmedAt)}.`;
  if (live.retriedBy && isActive(live))
    return `${live.retriedBy.name} już to ponawia.`;
  if (live.retriedBy && live.retriedAt)
    return `Element został ponowiony: ${live.retriedBy.name}, ${clock(live.retriedAt)}. Teraz: ${CASES[live.state].label.toLowerCase()}.`;
  return `Element się zmienił: ${CASES[live.state].label.toLowerCase()}.`;
}
