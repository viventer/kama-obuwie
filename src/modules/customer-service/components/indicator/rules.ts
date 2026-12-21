/** Pure rules of the "Obsługa klienta" indicator (spec §3.2, mockup D "Wskaźnik"): texts, links and the spoken name. */
import type { ThreadTab } from "@/modules/customer-service/schemas";
import type {
  IndicatorItem,
  IndicatorView,
} from "@/modules/customer-service/types";
import { clockOf, daysFrom, inDays, weekdayOf, whenOf } from "./time";

export const CUSTOMER_SERVICE_PAGE = "/admin-panel/customer-service";

const TAB_PATH = {
  MESSAGES: "messages",
  DISPUTES: "disputes",
  CLAIMS: "claims",
} as const satisfies Record<ThreadTab, string>;

const KIND_LABEL = {
  MESSAGES: "Wiadomość",
  DISPUTES: "Dyskusja",
  CLAIMS: "Reklamacja",
} as const satisfies Record<ThreadTab, string>;

export const itemTitle = ({ tab, topic }: IndicatorItem): string =>
  `${KIND_LABEL[tab]}: ${topic}`;

/** The thread opens in its tab, whatever filter the tab had. */
export const itemHref = ({ tab, threadId }: IndicatorItem): string =>
  `${CUSTOMER_SERVICE_PAGE}/${TAB_PATH[tab]}?thread=${encodeURIComponent(threadId)}`;

/** "Wszystkie" leads to the tab of the first item, or to the first tab when nothing waits. */
export const allHref = (view: Pick<IndicatorView, "preview">): string =>
  `${CUSTOMER_SERVICE_PAGE}/${TAB_PATH[view.preview[0]?.tab ?? "MESSAGES"]}`;

/** Why the item waits. `urgent` is drawn red and with the red icon. */
export function itemReason(
  { why }: IndicatorItem,
  now: number,
): { text: string; kind: "urgent" | "deadline" | "reminder" | "waiting" } {
  switch (why.kind) {
    case "CLAIM_DUE":
      return {
        kind: "urgent",
        text: `termin decyzji ${weekdayOf(why.dueAt)}, ${inDays(daysFrom(now, why.dueAt))}${why.hasLaterReminder ? ", przypomnienie później" : ""}`,
      };
    case "UNFINISHED":
      return { kind: "urgent", text: "uznanie niedokończone: Dokończ" };
    case "FIRST_REPLY":
      return {
        kind: "deadline",
        text: `pierwsza odpowiedź do ${weekdayOf(why.dueAt)}, ${clockOf(why.dueAt)}`,
      };
    case "REMINDER":
      return { kind: "reminder", text: "przypomnienie na dziś" };
    case "WAITING":
      return { kind: "waiting", text: `czeka od ${whenOf(why.since, now)}` };
  }
}

/** The state of the tile: what it shows is decided here, not in the markup. */
export type TileState =
  | { kind: "loading" }
  | { kind: "unreadable" }
  | { kind: "ready"; view: IndicatorView };

/** "Obsługa klienta, czeka: 15, pilne reklamacje: 1, brak aktualnych danych z Allegro" */
export function tileDescription(state: TileState): string {
  if (state.kind === "loading") return "ładowanie";
  if (state.kind === "unreadable") return "nie udało się odczytać stanu";
  const { total, urgentClaims, sync } = state.view;
  return [
    total ? `czeka: ${total}` : "nic nie czeka",
    urgentClaims ? `pilne reklamacje: ${urgentClaims}` : "",
    sync.isStale ? "brak aktualnych danych z Allegro" : "",
  ]
    .filter(Boolean)
    .join(", ");
}
