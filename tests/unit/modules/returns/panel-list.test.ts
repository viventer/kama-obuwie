import { describe, expect, it } from "vitest";
import {
  countByTab,
  type Filters,
  filterRows,
  NO_FILTERS,
} from "@/modules/returns/components/panel/list/filters";
import { reasonTranslations } from "@/modules/returns/constants";
import type { ReturnRow } from "@/modules/returns/schemas";
import { CUSTOMER_REASON_LABELS } from "@/modules/returns/schemas";
import { toAllegroRow, toShopRow } from "@/modules/returns/server/rows";
import { countReturnBuckets } from "@/modules/stats/sales";
import {
  buildMockupAllegroReturns,
  buildMockupReturns,
} from "../../../fixtures/returns";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const { orders, returns } = buildMockupReturns(NOW);

const shopRows = returns.map((storeReturn) =>
  toShopRow(
    storeReturn,
    orders.find(({ id }) => id === storeReturn.orderId),
    returns.filter(({ orderId }) => orderId === storeReturn.orderId),
    NOW,
  ),
);
const allegroRows = buildMockupAllegroReturns(NOW).map(toAllegroRow);
const rows: ReturnRow[] = [...shopRows, ...allegroRows];

const filtered = (changes: Partial<Filters>) =>
  filterRows(rows, { ...NO_FILTERS, ...changes }).map(({ number }) => number);

describe("returns table of both sources", () => {
  it("'Do zrobienia' holds what waits for a person, oldest first, and no other tab holds it", () => {
    const todo = filtered({ tab: "TODO" });
    expect(todo).toEqual(
      expect.arrayContaining([
        "K7MPX24", // parcel delivered
        "N6CFB94", // held
        "T5GBN36", // P24 did not answer
        "J4SNE17", // InPost gave no code
        "F6XPU88", // paid back, but the stock step failed
        "QX4T/2026", // Allegro, delivered
      ]),
    );
    // Not for us to do: in transit, refund at P24, closed.
    for (const number of ["R3VNC84", "M2KHT53", "C9RLY20", "A9HUF35"]) {
      expect(todo).not.toContain(number);
    }

    const waited = filterRows(rows, { ...NO_FILTERS, tab: "TODO" }).map(
      ({ statusChangedAt }) => Date.parse(statusChangedAt),
    );
    expect(waited).toEqual([...waited].sort((a, b) => a - b));

    const counts = countByTab(rows);
    expect(counts.TODO + counts.IN_PROGRESS + counts.CLOSED).toBe(rows.length);
    expect(counts.TODO).toBe(todo.length);
    expect(filtered({ tab: "CLOSED" })).not.toContain("F6XPU88");
  });

  it("a phrase searches every tab by number, any parcel code of the return and the customer", () => {
    // Q8NEW45 got a new code after the first one expired: the customer may still hold the old one.
    expect(filtered({ query: "7730425518" })).toEqual(["Q8NEW45"]);
    expect(filtered({ query: "1649305528" })).toEqual(["Q8NEW45"]);
    // Closed, so the tab "Do zrobienia" does not hold it; case and spaces do not matter.
    expect(filtered({ query: " #a9huf35 " })).toEqual(["A9HUF35"]);
    expect(filtered({ query: "marta_buty77" })).toEqual(["QX4T/2026"]);
    expect(filtered({ query: "nikt takiego" })).toEqual([]);
  });

  it("the source and the status narrow the list together", () => {
    const allegro = filtered({ tab: "ALL", source: "ALLEGRO" });
    expect(allegro).toHaveLength(allegroRows.length);
    expect(filtered({ tab: "ALL", source: "SHOP" })).toHaveLength(
      shopRows.length,
    );
    expect(
      filtered({ tab: "ALL", source: "SHOP", status: "NEEDS_CHECK" }),
    ).toEqual(expect.arrayContaining(["T5GBN36", "J4SNE17"]));
    expect(
      filtered({ tab: "ALL", source: "ALLEGRO", status: "NEEDS_CHECK" }),
    ).toEqual([]);
  });
});

describe("names of return reasons", () => {
  it("every reason Allegro documents has a Polish name, the same as the store form where they mean the same", () => {
    // The values of `reason.type` in the Allegro API documentation (customer returns).
    const documented = [
      "NONE",
      "MISTAKE",
      "TRANSPORT",
      "DAMAGED",
      "NOT_AS_DESCRIBED",
      "DONT_LIKE_IT",
      "OVERDUE_DELIVERY",
      "INCOMPLETE",
      "HIDDEN_FLAW",
      "OTHER_FLAW",
      "DIFFERENT",
      "COUNTERFEIT",
      "NOT_NEW",
      "TOO_LARGE",
      "TOO_SMALL",
      "NOT_AS_EXPECTED",
      "ORDERED_FOR_COMPARISON",
      "NOT_COMPATIBLE_WITH_VEHICLE",
      "UNEXPECTED_DOT_DATE",
      "WRONG_TIRE_SIZE",
      "WRONG_LOAD_OR_SPEED_INDEX",
      "DIFFERENT_TREAD_PATTERN",
    ];
    for (const type of documented) {
      expect(reasonTranslations[type], type).toBeTruthy();
      expect(reasonTranslations[type], type).not.toMatch(/^[A-Z_]+$/);
    }
    for (const type of ["TOO_SMALL", "TOO_LARGE", "DONT_LIKE_IT"] as const) {
      expect(reasonTranslations[type]).toBe(CUSTOMER_REASON_LABELS[type]);
    }
  });
});

describe("dashboard tile of returns", () => {
  it("counts open returns of both sources and leaves closed ones out", () => {
    const pick = (numbers: string[]) =>
      rows.filter(({ number }) => numbers.includes(number));
    const buckets = countReturnBuckets(
      pick([
        "R3VNC84", // store, created
        "M2KHT53", // store, sent
        "K7MPX24", // store, delivered
        "N6CFB94", // store, held
        "F6XPU88", // store, finished with a failed stock step
        "A9HUF35", // store, finished
        "C9RLY20", // store, waiting for P24
        "QX4T/2026", // Allegro, delivered
        "SB2W/2026", // Allegro, in transit
        "PK9D/2026", // Allegro, finished
      ]),
    );
    expect(
      Object.fromEntries(buckets.map(({ key, count }) => [key, count])),
    ).toEqual({
      created: 1,
      dispatched: 1,
      inTransit: 1,
      delivered: 2,
      check: 2,
    });
  });
});
