import { describe, expect, it } from "vitest";
import {
  pluralForm,
  resultButtonLabel,
} from "@/modules/background-actions/format";
import { groupSharedReasons } from "@/modules/background-actions/group-reasons";
import type { ActionItem, ItemState } from "@/server/background-actions/types";

const failed = (
  key: string,
  fixKey: string,
  reason: string,
  state: ItemState = "data_error",
): ActionItem => ({
  key,
  index: 0,
  name: key,
  state,
  reason,
  fix: { key: fixKey, label: "Popraw", href: "#" },
  attempts: 1,
  updatedAt: 0,
});

describe("groupSharedReasons", () => {
  it("groups data errors by fix key and reason from two items, leaves the rest alone", () => {
    const photo = "Allegro odrzuciło zdjęcie";
    const items = [
      failed("czarny-36", "zdjecia-czarny", photo),
      failed("o1", "zamowienie-1", "Zły numer telefonu"),
      failed("czarny-37", "zdjecia-czarny", photo),
      // Same reason, other place: one fix would not settle both.
      failed("o2", "zamowienie-2", "Zły numer telefonu"),
      // Same place, other reason.
      failed("czarny-38", "zdjecia-czarny", "Inny powód"),
      // Not a data error.
      failed("czarny-39", "zdjecia-czarny", photo, "transient_error"),
      { ...failed("biały-36", "zdjecia-biały", photo), fix: undefined },
      failed("biały-37", "zdjecia-biały", photo),
    ];

    expect(groupSharedReasons(items)).toEqual([
      {
        fixKey: "zdjecia-czarny",
        reason: photo,
        fix: { key: "zdjecia-czarny", label: "Popraw", href: "#" },
        keys: ["czarny-36", "czarny-37"],
      },
    ]);
  });
});

describe("Polish plural", () => {
  it("picks the form by the count, also for the result button", () => {
    const noun = ["etykietę", "etykiety", "etykiet"] as const;
    const label = (count: number) =>
      resultButtonLabel({ verb: "Pobierz", noun: [...noun], href: "#" }, count);
    expect(
      [0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 112].map((n) =>
        pluralForm(n, noun),
      ),
    ).toEqual([
      "etykiet",
      "etykietę",
      "etykiety",
      "etykiety",
      "etykiet",
      "etykiet",
      "etykiet",
      "etykiet",
      "etykiet",
      "etykiety",
      "etykiet",
      "etykiet",
    ]);
    expect([1, 3, 10].map(label)).toEqual([
      "Pobierz 1 etykietę",
      "Pobierz 3 etykiety",
      "Pobierz 10 etykiet",
    ]);
  });
});
