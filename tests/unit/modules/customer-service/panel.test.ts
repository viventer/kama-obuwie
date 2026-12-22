import { describe, expect, it } from "vitest";
import {
  allHref,
  itemHref,
  itemReason,
  tileDescription,
} from "@/modules/customer-service/components/indicator/rules";
import {
  claimChoicesLabel,
  insertField,
  statisticsOf,
} from "@/modules/customer-service/components/settings/logic";
import {
  FIXTURES_NOW,
  indicatorScenes,
} from "@/modules/customer-service/fixtures";

// Monday 14 December 2026, 10:20 in Poland.
const now = Date.parse(FIXTURES_NOW);

describe("indicator", () => {
  it("tells the urgent claim apart and opens a thread in its tab", () => {
    const [claim, ...others] = indicatorScenes.urgentClaim.preview;
    expect(claim && itemReason(claim, now)).toEqual({
      kind: "urgent",
      text: "termin decyzji śr 16.12, za 2 dni",
    });
    expect(others.some((item) => itemReason(item, now).kind === "urgent")).toBe(
      true,
    );
    expect(claim && itemHref(claim)).toMatch(
      /^\/admin-panel\/customer-service\/claims\?thread=issue_/,
    );
    // "Wszystkie" goes to the tab of the first thread, the messages when nothing waits.
    expect(allHref(indicatorScenes.urgentClaim)).toBe(
      "/admin-panel/customer-service/claims",
    );
    expect(allHref(indicatorScenes.nothing)).toBe(
      "/admin-panel/customer-service/messages",
    );
  });

  it("names the state of the tile for a screen reader", () => {
    const ready = (
      view: (typeof indicatorScenes)[keyof typeof indicatorScenes],
    ) => tileDescription({ kind: "ready", view });
    expect(ready(indicatorScenes.nothing)).toBe("nic nie czeka");
    expect(ready(indicatorScenes.urgentClaim)).toBe(
      "czeka: 15, pilne reklamacje: 1",
    );
    expect(ready(indicatorScenes.stale)).toBe(
      "czeka: 15, pilne reklamacje: 1, brak aktualnych danych z Allegro",
    );
    expect(tileDescription({ kind: "unreadable" })).toBe(
      "nie udało się odczytać stanu",
    );
  });
});

describe("template editor", () => {
  it("puts a field where the cursor is, or in place of the selection", () => {
    expect(
      insertField("Rozmiar  jest", { start: 8, end: 8 }, "rozmiar"),
    ).toEqual({
      text: "Rozmiar {rozmiar} jest",
      caret: 17,
    });
    expect(
      insertField("Rozmiar XX jest", { start: 8, end: 10 }, "model"),
    ).toEqual({
      text: "Rozmiar {model} jest",
      caret: 15,
    });
  });

  it("counts the messages sent unchanged since the last change of the variant", () => {
    expect(
      statisticsOf({ sent: 20, unchanged: 18, edited: 1, manual: 1 }),
    ).toEqual({ sent: true, text: "18 z 20 bez zmian", share: 90 });
    expect(
      statisticsOf({ sent: 0, unchanged: 0, edited: 0, manual: 0 }),
    ).toEqual({ sent: false });
  });

  it("says which choices of the claim window a variant belongs to", () => {
    expect(
      claimChoicesLabel({ resolution: "REFUND", stage: "NO_RETURN" }),
    ).toBe("okno „Uznaj reklamację”: zwrot wpłaty, bez odsyłania butów");
    expect(
      claimChoicesLabel({ resolution: null, stage: "RETURN_REQUEST" }),
    ).toBe("okno „Uznaj reklamację”: każde rozwiązanie, z prośbą o odesłanie");
    expect(claimChoicesLabel(null)).toBeNull();
  });
});
