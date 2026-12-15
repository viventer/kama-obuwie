import { expect, it } from "vitest";
import {
  type ActionItems,
  applyActionItems,
  markWaiting,
  staleItems,
} from "@/modules/promotions/components/action/offer-states";
import type { OfferStates } from "@/modules/promotions/components/contract";
import type {
  ActionItem,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";

const action = (id: string, startedAt: number) =>
  ({ id, startedAt }) as ActionSummary;
const item = (key: string, state: ItemState) => ({ key, state }) as ActionItem;
const source = (id: string, startedAt: number, items: ActionItem[]) =>
  ({ action: action(id, startedAt), items }) satisfies ActionItems;

it("never frees an offer sent a moment ago because of what F9 has not told yet", () => {
  const sent = markWaiting(new Map(), ["1", "2"]);

  // A read without the new action, and one with an old failed item of the same offer.
  const failedBefore = source("old", 100, [item("1", "data_error")]);
  const stale = staleItems(["1", "2"], [failedBefore]);
  expect(applyActionItems(sent, [], stale)).toBe(sent);
  expect(applyActionItems(sent, [failedBefore], stale).get("1")).toBe(
    "waiting",
  );

  // The new action decides from its first item, whatever it says.
  const now = source("new", 200, [
    item("1", "transient_error"),
    item("2", "running"),
  ]);
  const states: OfferStates = applyActionItems(
    sent,
    [failedBefore, now],
    stale,
  );
  expect(states.get("1")).toBe("transient_error");
  expect(states.get("2")).toBe("running");
});

it("takes the state of the newest action when two of them have the offer", () => {
  const states = applyActionItems(
    new Map(),
    [
      source("new", 200, [item("1", "running")]),
      source("old", 100, [item("1", "data_error")]),
    ],
    new Map(),
  );
  expect(states.get("1")).toBe("running");
});
