import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CRITERIA,
  MIN_PROVEN_SCORE,
  PROPOSAL_COUNT,
} from "@/modules/promotions/rules/config";
import {
  addDays,
  daysBetween,
  warsawDate,
} from "@/modules/promotions/rules/dates";
import {
  categoryAssignments,
  POPULARITY,
} from "@/modules/promotions/rules/popularity";
import { pickProposals } from "@/modules/promotions/rules/proposals";
import {
  isNewColour,
  scoreColour,
  scoreOffer,
  WAITING_FOR_SEASON,
} from "@/modules/promotions/rules/score";
import { seasonFor } from "@/modules/promotions/rules/season";
import type { PromotionColour } from "@/modules/promotions/schemas";
import {
  BOOTS,
  colour,
  colourOf,
  daysAgo,
  NO_SEASON,
  SANDALS,
  score,
  size,
  strongSizes,
  TODAY,
} from "./build";
import { SHEET_COLOURS, SHEET_PROPOSALS, SHEET_SCORES } from "./sheet-example";

const ORDERS = "Zamówienia tej oferty";
const EFFECT = "Efekt wcześniejszego wyróżnienia";

const proposedOffers = (colours: PromotionColour[], date = TODAY) => {
  const { fresh, proven } = pickProposals(colours, date);
  return [...fresh, ...proven];
};

const fresh = (id: string, orders = 1) =>
  colour(id, {
    highlight: null,
    createdOn: TODAY,
    sizes: strongSizes(orders),
  });
const proven = (id: string, orders = 1) =>
  colour(id, { sizes: strongSizes(orders) });
const many = (
  prefix: string,
  n: number,
  make: (id: string) => PromotionColour,
) =>
  Array.from({ length: n }, (_, i) =>
    make(`${prefix}${String(i).padStart(2, "0")}`),
  );

describe("mandatory conditions", () => {
  it("never propose an offer that misses a condition, even when its score is high", () => {
    const run = (pairs: number[]) =>
      pairs.map((p, i) => size(String(37 + i), p, p > 0 ? 3 : 0, 100, 5));
    const running = strongSizes().map((s) => ({
      ...s,
      highlighted: s.size === "38",
    }));
    const cases = [
      {
        name: "two available sizes",
        colour: colour("few", { sizes: run([3, 3, 0]) }),
        target: "38",
        reason: "w kolorze dostępne tylko 2 rozmiary",
      },
      {
        name: "no available neighbour",
        colour: colour("lonely", { sizes: run([3, 0, 3, 3]) }),
        target: "37",
        reason: "brak sąsiednich rozmiarów",
      },
      {
        name: "offer already highlighted",
        colour: colour("running", {
          highlight: { state: "running", endsOn: null, sales: 2 },
          sizes: running,
        }),
        target: "38",
        reason: "ta oferta jest już wyróżniona",
      },
      {
        name: "last highlight sold nothing 3 days ago",
        colour: colour("resting", {
          highlight: { state: "ended", endedOn: daysAgo(3), sales: 0 },
        }),
        target: "38",
        reason: "ostatnie wyróżnienie nic nie sprzedało, kolor wróci za 4 dni",
      },
    ];
    for (const c of cases) {
      const result = score(c.colour, c.target);
      expect(result.unmet, c.name).toContain(c.reason);
      expect(result.score, c.name).toBeGreaterThanOrEqual(1);
      expect(proposedOffers([c.colour]), c.name).not.toContain(
        `${c.colour.id}:${c.target}`,
      );
    }
    const ok = colour("ok");
    expect(score(ok, "38").unmet).toEqual([]);
    expect(proposedOffers([ok])).toContain("ok:38");
  });

  it("brings a colour back after 7 days only when its last highlight sold nothing", () => {
    // [days since the highlight ended, sales in it, proposed again]
    const table: [number | null, number | null, boolean][] = [
      [6, 0, false],
      [7, 0, true],
      [0, 2, true],
      [3, 1, true],
      // History unknown (no billing permission): the pause does not apply.
      [null, null, true],
    ];
    for (const [days, sales, expected] of table) {
      const c = colour("back", {
        highlight: {
          state: "ended",
          endedOn: days === null ? null : daysAgo(days),
          sales,
        },
      });
      expect(
        proposedOffers([c]).length > 0,
        `${days} days, ${sales} sales`,
      ).toBe(expected);
    }
  });
});

describe("thresholds", () => {
  const ended = (days: number) =>
    colour("edge", {
      sizes: strongSizes(0).map((s) => ({ ...s, visits: 10, watchers: 0 })),
      orders: 0,
      highlight: { state: "ended", endedOn: daysAgo(days), sales: 3 },
    });

  it("counts the effect of a highlight in full for 30 days and not at all from the 90th", () => {
    const points = (days: number) =>
      score(ended(days), "38").criteria.find((c) => c.name === EFFECT)
        ?.points ?? NaN;
    const full = points(0);
    expect(full).toBeGreaterThan(0);
    expect(points(30)).toBe(full);
    expect(points(31)).toBeLessThan(full);
    expect(points(89)).toBeGreaterThan(0);
    expect(points(90)).toBe(0);
  });

  it("proposes a proven colour from the score of 45", () => {
    // Taken from the same colour: the effect fades with the days, so the score falls by steps (45 on day 87, 44 on day 88).
    const table: [number, number, boolean][] = [
      [87, 45, true],
      [88, 44, false],
    ];
    for (const [days, expectedScore, proposed] of table) {
      const c = ended(days);
      expect(score(c, "38").score, `${days} days`).toBe(expectedScore);
      expect(proposedOffers([c]).length > 0, `${days} days`).toBe(proposed);
    }
  });

  it("keeps a new colour with no orders waiting while the season index is below 0.3", () => {
    const sandals = (date: string) =>
      colour("sandal", {
        category: SANDALS,
        highlight: null,
        createdOn: addDays(date, -1),
        sizes: strongSizes(0),
      });
    // Women's sandals in January: 0.294 on the 26th, exactly 0.3 on the 27th.
    const table: [string, number, boolean][] = [
      ["2027-01-26", 0.294, true],
      ["2027-01-27", 0.3, false],
    ];
    for (const [date, index, waiting] of table) {
      expect(seasonFor(SANDALS, date)?.index, date).toBeCloseTo(index, 9);
      expect(
        score(sandals(date), "38", date).waiting?.reason === "season",
        date,
      ).toBe(waiting);
    }
  });

  it("moves a high-scoring colour to proven on its eighth calendar day", () => {
    const item = fresh("item", 3);
    expect(pickProposals([item], addDays(TODAY, 6))).toEqual({
      fresh: ["item:38"],
      proven: [],
    });
    expect(pickProposals([item], addDays(TODAY, 7))).toEqual({
      fresh: [],
      proven: ["item:38"],
    });
  });
});

describe("score", () => {
  it("awards whole base points at the stock, visit and watcher thresholds before scaling new colours", () => {
    const cases = [
      [0, 0, 0, 0, 0, 0],
      [1, 2, 1, 3, 0, 1],
      [2, 3, 2, 6, 1, 1],
      [3, 7, 3, 9, 1, 2],
      [4, 8, 5, 9, 2, 2],
      [1, 14, 6, 3, 2, 3],
      [1, 15, 7, 3, 3, 3],
      [1, 25, 0, 3, 3, 0],
      [1, 26, 0, 3, 4, 0],
      [1, 40, 0, 3, 4, 0],
      [1, 41, 0, 3, 5, 0],
      [1, 70, 0, 3, 5, 0],
      [1, 71, 0, 3, 6, 0],
    ];
    for (const [
      pairs,
      visits,
      watchers,
      stockPoints,
      visitPoints,
      favouritePoints,
    ] of cases) {
      for (const createdOn of [TODAY, daysAgo(7)]) {
        const c = colour("steps", {
          createdOn,
          highlight: null,
          sizes: [size("38", pairs, 0, visits, watchers)],
        });
        const scale = createdOn === TODAY ? 100 / 85 : 1;
        const { criteria } = score(c, "38");
        for (const [name, points] of Object.entries({
          "Dostępne pary": stockPoints,
          Wizyty: visitPoints,
          Ulubione: favouritePoints,
        })) {
          expect(
            criteria.find((p) => p.name === name)?.points,
            name,
          ).toBeCloseTo(points * scale, 9);
        }
      }
    }
  });

  it("ranks 3 orders above none even when it is the last pair", () => {
    const c = colour("pairs", {
      sizes: [
        size("37", 4, 0, 60, 4),
        size("38", 1, 3, 60, 4),
        size("39", 6, 0, 60, 4),
      ],
    });
    expect(score(c, "38").score).toBeGreaterThan(score(c, "39").score);
    expect(score(c, "38").score).toBeGreaterThan(score(c, "37").score);

    // Points for the orders of the offer: 1 → 10, 2 → 12.3, 3 → 13.3, 5 → 14.3 (spec §2.2).
    const expected: [number, number][] = [
      [1, 10],
      [2, 12.3],
      [3, 13.3],
      [5, 14.3],
    ];
    for (const [orders, points] of expected) {
      const sized = colour("orders", {
        sizes: [
          size("37", 3, 0, 9, 0),
          size("38", 3, orders, 9, 0),
          size("39", 3, 0, 9, 0),
        ],
      });
      const got = score(sized, "38").criteria.find((p) => p.name === ORDERS);
      expect(got?.points, `${orders} orders`).toBeCloseTo(points, 1);
    }
  });

  it("adds up to 100 and the breakdown sums to the score, for proven and new colours", () => {
    expect(CRITERIA.reduce((sum, c) => sum + c.max, 0)).toBe(100);
    const provenScore = score(colour("proven"), "38");
    const freshScore = score(fresh("fresh"), "38");
    for (const s of [provenScore, freshScore]) {
      expect(s.criteria.reduce((sum, c) => sum + c.max, 0)).toBeCloseTo(100, 9);
      expect(s.score).toBe(
        Math.max(
          1,
          Math.round(s.criteria.reduce((sum, c) => sum + c.points, 0)),
        ),
      );
    }
    expect(provenScore.criteria.map((c) => c.name)).toContain(EFFECT);
    // A new colour has no effect row: its 15 points are spread over the rest (× 100/85).
    expect(freshScore.criteria.map((c) => c.name)).not.toContain(EFFECT);
    expect(freshScore.criteria.find((c) => c.name === ORDERS)?.max).toBeCloseTo(
      (16 * 100) / 85,
      9,
    );
    // Same input, same output.
    expect(score(colour("proven"), "38")).toEqual(provenScore);
    // The score is never below 1, even when every criterion is near zero (communion shoes in December, no sales).
    const floor = colour("floor", {
      category: { rootCategory: "obuwie dziecięce", name: "komunijne" },
      highlight: { state: "running", endsOn: null, sales: 0 },
      visits: 10_000_000,
      sizes: [size("37", 0, 0, 0, 0), size("38", 0, 0, 0, 0)],
    });
    const lowest = score(floor, "37");
    expect(lowest.criteria.reduce((sum, c) => sum + c.points, 0)).toBeLessThan(
      0.5,
    );
    expect(lowest.score).toBe(1);
    // A size without an active offer has no score.
    const noOffer = colour("none", {
      sizes: [{ ...size("37", 3, 0, 0, 0), offerId: null }, ...strongSizes()],
    });
    expect(scoreOffer(noOffer, "37", TODAY)).toBeNull();
  });

  it("matches the reference sheet script on its example data", () => {
    const scores: Record<string, number> = {};
    for (const c of SHEET_COLOURS) {
      for (const s of scoreColour(c, TODAY)) {
        if (s.size.pairs > 0) scores[s.size.offerId] = s.score.score;
      }
    }
    expect(scores).toEqual(SHEET_SCORES);

    const proposals = pickProposals(SHEET_COLOURS, TODAY);
    expect(proposals).toEqual(SHEET_PROPOSALS);
  });
});

describe("season", () => {
  it("scores the ten-day window against the annual mean with priority for the category peak", () => {
    const cases: [string, string, number][] = [
      ["sandałki", "2026-12-18", 0],
      ["sportowe", "2026-12-18", 3],
      ["baleriny", "2026-12-18", 6],
      ["zimowe", "2026-12-18", 9],
      ["zimowe", "2026-12-28", 6],
      ["baleriny", "2026-05-01", 9],
      ["baleriny", "2026-04-30", 12],
    ];
    for (const [name, date, expected] of cases) {
      const c = colour("season", {
        category: { rootCategory: "obuwie dziecięce", name },
      });
      expect(
        score(c, "38", date).criteria.find((p) => p.name === "Sezon")?.points,
        name + date,
      ).toBe(expected);
    }
    expect(
      score(colour("missing", { category: null }), "38").criteria.find(
        (p) => p.name === "Sezon",
      )?.points,
    ).toBe(6);
  });

  it("turns the popularity sheet into an index and assigns our categories to its rows", () => {
    const botki = 57 / (423 / 12);
    // [category, date, index]; null = the category has no assignment (the score counts 1)
    const table: [PromotionColour["category"], string, number | null][] = [
      [BOOTS, TODAY, botki],
      // Case and spaces do not matter.
      [
        { rootCategory: "obuwie damskie", name: " Botki/Kozaki " },
        TODAY,
        botki,
      ],
      // Not in the sheet: the most similar row (decision of 2026-12-11).
      [{ rootCategory: "obuwie damskie", name: "śniegowce" }, TODAY, botki],
      // The 10 days run over the new year: 4 days of December and 6 of January.
      [
        { rootCategory: "obuwie dziecięce", name: "zimowe" },
        "2026-12-28",
        (4 * 23 + 6 * 13) / 10 / (237 / 12),
      ],
      [{ rootCategory: "akcesoria", name: "skarpetki" }, TODAY, null],
      [NO_SEASON, TODAY, null],
      [null, TODAY, null],
    ];
    for (const [category, date, expected] of table) {
      const got = seasonFor(category, date);
      const label = `${category?.name} ${date}`;
      if (expected === null) expect(got, label).toBeNull();
      else expect(got?.index, label).toBeCloseTo(expected, 9);
    }

    expect(POPULARITY).toHaveLength(39);
    const rows = new Set(POPULARITY.map(([key]) => key));
    for (const [key, months] of POPULARITY) {
      expect(months, key).toHaveLength(12);
      expect(
        months.reduce((a, b) => a + b, 0),
        key,
      ).toBeGreaterThan(0);
    }
    for (const a of categoryAssignments())
      expect(rows.has(a.row), `${a.ours} → ${a.row}`).toBe(true);
  });

  it("keeps the popularity table equal to the sheet it was copied from", () => {
    const file = new URL(
      "../../../../docs/new-version/features/F7-wyroznienia/ocena/popularnosc-kategorii.csv",
      import.meta.url,
    );
    let group = "";
    const sheet = readFileSync(file, "utf8")
      .split(/\r?\n/)
      .slice(1)
      .filter((line) => line.trim() !== "")
      .map((line): [string, number[]] => {
        const [first, category, ...months] = line.split(",");
        if (first) group = first;
        return [`${group} ${category}`, months.map(Number)];
      });
    expect(POPULARITY.map(([key, months]) => [key, [...months]])).toEqual(
      sheet,
    );
  });

  it("counts days on whole Warsaw dates", () => {
    expect(daysBetween("2026-12-28", "2027-01-02")).toBe(5);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(warsawDate(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(warsawDate(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
  });
});

describe("new colours", () => {
  it("waits for the season without orders", () => {
    const sandals = (orders: number) =>
      colour("sandal", {
        category: SANDALS,
        highlight: null,
        createdOn: TODAY,
        sizes: strongSizes(orders),
      });
    // Sandals in December: index 0.18, below 0.3.
    expect(score(sandals(0), "38").waiting?.text).toBe(WAITING_FOR_SEASON);
    expect(proposedOffers([sandals(0)])).toEqual([]);
    // The first order unblocks the colour.
    expect(score(sandals(1), "38").waiting).toBeNull();
    expect(proposedOffers([sandals(1)])).toContain("sandal:38");
  });

  it("exempts only unhighlighted colours added in the last seven calendar days from the threshold", () => {
    const never = (id: string, createdOn: string | null) =>
      colour(id, {
        highlight: null,
        createdOn,
        category: NO_SEASON,
        sizes: [
          size("37", 1, 0, 0, 0),
          size("38", 1, 0, 0, 0),
          size("39", 1, 0, 0, 0),
        ],
      });
    const inQueue = never("in", daysAgo(6));
    const older = never("older", daysAgo(7));

    expect(isNewColour(inQueue, TODAY)).toBe(true);
    expect(isNewColour(older, TODAY)).toBe(false);
    expect(isNewColour(never("undated", null), TODAY)).toBe(false);
    expect(isNewColour(never("future", addDays(TODAY, 1)), TODAY)).toBe(false);
    expect(isNewColour({ ...proven("used"), createdOn: TODAY }, TODAY)).toBe(
      false,
    );
    // Older colours never highlighted are proven, with no points (and no scaling) for the effect.
    const old = score(older, "38");
    const effect = old.criteria.find((c) => c.name === EFFECT);
    expect([effect?.points, effect?.max]).toEqual([0, 15]);

    // Both score below 45. Only the new one is proposed: the threshold is for proven colours.
    expect(score(inQueue, "38").score).toBeLessThan(MIN_PROVEN_SCORE);
    expect(old.score).toBeLessThan(MIN_PROVEN_SCORE);
    expect(proposedOffers([inQueue, older])).toEqual(["in:38"]);
  });
});

describe("proposals", () => {
  it("puts new colours first, up to 60% of the slots, and gives unused slots to proven colours only", () => {
    const counts = (colours: PromotionColour[]) => {
      const r = pickProposals(colours, TODAY);
      return [r.fresh.length, r.proven.length];
    };
    expect(PROPOSAL_COUNT).toBe(20);
    expect(counts([...many("n", 15, fresh), ...many("p", 15, proven)])).toEqual(
      [12, 8],
    );
    expect(counts([...many("n", 5, fresh), ...many("p", 30, proven)])).toEqual([
      5, 15,
    ]);
    // Free slots of proven colours are not given to new ones.
    expect(counts([...many("n", 30, fresh), ...many("p", 3, proven)])).toEqual([
      12, 3,
    ]);
    expect(counts(many("n", 30, fresh))).toEqual([12, 0]);
  });

  it("ranks new colours by score within the seven-day window", () => {
    const date = addDays(TODAY, 6);
    const waiting = colour("waiting", {
      category: NO_SEASON,
      highlight: null,
      createdOn: TODAY,
      sizes: strongSizes(0),
    });
    const stronger = colour("stronger", {
      category: NO_SEASON,
      highlight: null,
      createdOn: addDays(date, -3),
      sizes: strongSizes(3),
    });
    expect(score(stronger, "38", date).score).toBeGreaterThan(
      score(waiting, "38", date).score,
    );
    expect(
      pickProposals([stronger, waiting], date).fresh.map(colourOf),
    ).toEqual(["stronger", "waiting"]);
  });

  it("applies the one-colour-per-model rule separately in each group", () => {
    const lavora = (c: PromotionColour): PromotionColour => ({
      ...c,
      model: "Lavora",
    });
    const other = (c: PromotionColour): PromotionColour => ({
      ...c,
      model: "Other",
    });
    const result = pickProposals(
      [
        lavora(fresh("n1", 5)),
        lavora(fresh("n2", 4)),
        other(fresh("n3", 1)),
        lavora(proven("p1", 5)),
        lavora(proven("p2", 4)),
        other(proven("p3", 1)),
      ],
      TODAY,
    );
    // A new colour of Lavora does not block a proven one. Within a group the second Lavora goes last.
    expect(result.fresh.map(colourOf)).toEqual(["n1", "n3", "n2"]);
    expect(result.proven.map(colourOf)).toEqual(["p1", "p3", "p2"]);
  });

  it("gives colours of one model different sizes, also across groups", () => {
    const lavora = (c: PromotionColour): PromotionColour => ({
      ...c,
      model: "Lavora",
      sizes: c.sizes.map((s) => (s.size === "38" ? { ...s, orders: 3 } : s)),
    });
    const result = pickProposals(
      [lavora(fresh("n1")), lavora(proven("p1")), lavora(proven("p2"))],
      TODAY,
    );
    const sizes = [...result.fresh, ...result.proven].map(
      (id) => id.split(":")[1],
    );
    expect(sizes[0]).toBe("38");
    expect(new Set(sizes).size).toBe(3);
  });

  it("returns the same proposals for any order of the input, also for ties", () => {
    const colours = many("n", 25, fresh);
    const forward = pickProposals(colours, TODAY);
    expect(pickProposals([...colours].reverse(), TODAY)).toEqual(forward);
    expect(forward.fresh).toHaveLength(12);
  });
});
