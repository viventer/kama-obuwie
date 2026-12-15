import { describe, expect, it } from "vitest";
import {
  CRITERIA,
  MIN_PROVEN_SCORE,
  NEW_QUEUE_BACKLOG_DAYS,
  NEW_QUEUE_START,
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
  scoreColour,
  scoreOffer,
  WAITING_FOR_SEASON,
} from "@/modules/promotions/rules/score";
import { seasonIndex } from "@/modules/promotions/rules/season";
import {
  BOOTS,
  colour,
  daysAgo,
  NO_SEASON,
  SANDALS,
  size,
  strongSizes,
  TODAY,
} from "./build";
import { SHEET_COLOURS, SHEET_PROPOSALS, SHEET_SCORES } from "./sheet-example";

const proposedOffers = (
  colours: Parameters<typeof pickProposals>[0],
  date = TODAY,
) => {
  const { fresh, proven } = pickProposals(colours, date);
  return [...fresh, ...proven].map((p) => p.offerId);
};

describe("mandatory conditions", () => {
  it("never propose an offer that misses a condition, even when its score is high", () => {
    const three = (pairs: number[]) =>
      pairs.map((p, i) => size(String(37 + i), p, p > 0 ? 3 : 0, 100, 5));
    const cases = [
      {
        name: "two available sizes",
        colour: colour("few", { sizes: three([3, 3, 0]) }),
        target: "few:38",
        reason: "w kolorze dostępne tylko 2 rozmiary",
      },
      {
        name: "no available neighbour",
        colour: colour("lonely", { sizes: three([3, 0, 3, 3]) }),
        target: "lonely:37",
        reason: "brak sąsiednich rozmiarów",
      },
      {
        name: "offer already highlighted",
        colour: colour("running", {
          highlight: { status: "active", size: "38", sales: 2 },
        }),
        target: "running:38",
        reason: "ta oferta jest już wyróżniona",
      },
      {
        name: "last highlight sold nothing 3 days ago",
        colour: colour("resting", {
          highlight: { status: "ended", endedOn: daysAgo(3), sales: 0 },
        }),
        target: "resting:38",
        reason: "ostatnie wyróżnienie nic nie sprzedało, kolor wróci za 4 dni",
      },
    ];
    for (const c of cases) {
      const score = scoreOffer(c.colour, c.target.split(":")[1], TODAY);
      expect(
        score.unmet.map((u) => u.text),
        c.name,
      ).toContain(c.reason);
      expect(score.score, c.name).toBeGreaterThanOrEqual(1);
      expect(proposedOffers([c.colour]), c.name).not.toContain(c.target);
    }
    const ok = colour("ok");
    expect(scoreOffer(ok, "38", TODAY).unmet).toEqual([]);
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
          status: "ended",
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

describe("score", () => {
  it("ranks 3 orders above none even when it is the last pair", () => {
    const c = colour("pairs", {
      sizes: [
        size("37", 4, 0, 60, 4),
        size("38", 1, 3, 60, 4),
        size("39", 6, 0, 60, 4),
      ],
    });
    expect(scoreOffer(c, "38", TODAY).score).toBeGreaterThan(
      scoreOffer(c, "39", TODAY).score,
    );
    expect(scoreOffer(c, "38", TODAY).score).toBeGreaterThan(
      scoreOffer(c, "37", TODAY).score,
    );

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
      const got = scoreOffer(sized, "38", TODAY).points.find(
        (p) => p.key === "orders",
      );
      expect(got?.points, `${orders} orders`).toBeCloseTo(points, 1);
    }
  });

  it("adds up to 100 and the breakdown sums to the score, for proven and new colours", () => {
    expect(CRITERIA.reduce((sum, c) => sum + c.max, 0)).toBe(100);
    const proven = scoreOffer(colour("proven"), "38", TODAY);
    const fresh = scoreOffer(
      colour("fresh", {
        highlight: { status: "never" },
        addedOn: NEW_QUEUE_START,
      }),
      "38",
      TODAY,
    );
    for (const s of [proven, fresh]) {
      expect(s.points.reduce((sum, p) => sum + p.max, 0)).toBeCloseTo(100, 9);
      expect(s.score).toBe(
        Math.max(1, Math.round(s.points.reduce((sum, p) => sum + p.points, 0))),
      );
    }
    expect(proven.isNew).toBe(false);
    expect(fresh.isNew).toBe(true);
    expect(proven.points.map((p) => p.key)).toContain("effect");
    // A new colour has no effect row: its 15 points are spread over the rest (× 100/85).
    expect(fresh.points.map((p) => p.key)).not.toContain("effect");
    expect(fresh.points.find((p) => p.key === "orders")?.max).toBeCloseTo(
      (16 * 100) / 85,
      9,
    );
    // Same input, same output.
    expect(scoreOffer(colour("proven"), "38", TODAY)).toEqual(proven);
  });

  it("matches the reference sheet script on its example data", () => {
    const scores: Record<string, number> = {};
    for (const c of SHEET_COLOURS) {
      for (const s of scoreColour(c, TODAY)) scores[s.offerId] = s.score;
    }
    expect(scores).toEqual(SHEET_SCORES);

    const proposals = pickProposals(SHEET_COLOURS, TODAY);
    expect({
      fresh: proposals.fresh.map((p) => p.offerId),
      proven: proposals.proven.map((p) => p.offerId),
    }).toEqual(SHEET_PROPOSALS);
  });
});

describe("season", () => {
  it("turns the popularity sheet into an index and assigns our categories to its rows", () => {
    const on = (
      category: { rootCategory: string; name: string },
      date = TODAY,
    ) => seasonIndex(category, date);
    // [category, date, index, assigned]
    const table: [
      { rootCategory: string; name: string },
      string,
      number,
      boolean,
    ][] = [
      [BOOTS, TODAY, 57 / (423 / 12), true],
      // Case and spaces do not matter.
      [
        { rootCategory: "Obuwie Damskie", name: " Botki/Kozaki " },
        TODAY,
        57 / (423 / 12),
        true,
      ],
      // Not in the sheet: the most similar row (decision of 2026-12-11).
      [
        { rootCategory: "obuwie damskie", name: "śniegowce" },
        TODAY,
        57 / (423 / 12),
        true,
      ],
      // The 10 days run over the new year: 4 days of December and 6 of January.
      [
        { rootCategory: "obuwie dziecięce", name: "zimowe" },
        "2026-12-28",
        (4 * 23 + 6 * 13) / 10 / (237 / 12),
        true,
      ],
      // No assignment: index 1.
      [{ rootCategory: "akcesoria", name: "skarpetki" }, TODAY, 1, false],
      [NO_SEASON, TODAY, 1, false],
    ];
    for (const [category, date, index, assigned] of table) {
      const got = on(category, date);
      expect(got.index, `${category.name} ${date}`).toBeCloseTo(index, 9);
      expect(got.assigned, `${category.name} ${date}`).toBe(assigned);
    }
    expect(
      scoreOffer(
        colour("x", { category: NO_SEASON }),
        "38",
        TODAY,
      ).warnings.join(),
    ).toContain("nie ma przypisanego sezonu");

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

  it("counts days on whole Warsaw dates", () => {
    expect(daysBetween("2026-12-28", "2027-01-02")).toBe(5);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(warsawDate(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(warsawDate(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
  });
});

describe("new colours", () => {
  it("waits for the season without orders and warns after 30 days in season", () => {
    const sandals = (orders: number) =>
      colour("sandal", {
        category: SANDALS,
        highlight: { status: "never" },
        addedOn: NEW_QUEUE_START,
        sizes: strongSizes(orders),
      });
    // Sandals in December: index 0.18, below 0.3.
    expect(scoreOffer(sandals(0), "38", TODAY).waiting).toBe(
      WAITING_FOR_SEASON,
    );
    expect(proposedOffers([sandals(0)])).toEqual([]);
    // The first order unblocks the colour.
    expect(scoreOffer(sandals(1), "38", TODAY).waiting).toBeNull();
    expect(proposedOffers([sandals(1)])).toContain("sandal:38");

    const inSeason = colour("season", {
      category: NO_SEASON,
      highlight: { status: "never" },
      addedOn: NEW_QUEUE_START,
    });
    const warned = (days: number) =>
      scoreOffer(inSeason, "38", addDays(NEW_QUEUE_START, days)).warnings.some(
        (w) => w.includes("ponad 30 dni"),
      );
    expect([warned(30), warned(31)]).toEqual([false, true]);
  });

  it("starts the queue on the configured date and keeps new colours out of the score threshold", () => {
    const never = (id: string, addedOn: string) =>
      colour(id, {
        highlight: { status: "never" },
        addedOn,
        category: NO_SEASON,
        sizes: [
          size("37", 1, 0, 0, 0),
          size("38", 1, 0, 0, 0),
          size("39", 1, 0, 0, 0),
        ],
      });
    const inQueue = never(
      "in",
      addDays(NEW_QUEUE_START, -NEW_QUEUE_BACKLOG_DAYS),
    );
    const older = never(
      "older",
      addDays(NEW_QUEUE_START, -NEW_QUEUE_BACKLOG_DAYS - 1),
    );

    expect(scoreOffer(inQueue, "38", TODAY).isNew).toBe(true);
    // Older colours never highlighted are proven, with no points (and no scaling) for the effect.
    const old = scoreOffer(older, "38", TODAY);
    expect(old.isNew).toBe(false);
    const effect = old.points.find((p) => p.key === "effect");
    expect([effect?.points, effect?.max]).toEqual([0, 15]);

    // Both score below 45. Only the new one is proposed: the threshold is for proven colours.
    expect(scoreOffer(inQueue, "38", TODAY).score).toBeLessThan(
      MIN_PROVEN_SCORE,
    );
    expect(old.score).toBeLessThan(MIN_PROVEN_SCORE);
    expect(proposedOffers([inQueue, older])).toEqual(["in:38"]);
  });
});

describe("proposals", () => {
  const many = (
    prefix: string,
    n: number,
    make: (id: string) => ReturnType<typeof colour>,
  ) =>
    Array.from({ length: n }, (_, i) =>
      make(`${prefix}${String(i).padStart(2, "0")}`),
    );
  const fresh = (id: string, orders = 1) =>
    colour(id, {
      highlight: { status: "never" },
      addedOn: NEW_QUEUE_START,
      sizes: strongSizes(orders),
    });
  const proven = (id: string, orders = 1) =>
    colour(id, { sizes: strongSizes(orders) });

  it("puts new colours first, up to 60% of the slots, and gives unused slots to proven colours only", () => {
    const counts = (colours: Parameters<typeof pickProposals>[0]) => {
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

  it("puts new colours waiting more than 14 days before the other new colours", () => {
    const date = addDays(NEW_QUEUE_START, 20);
    const waiting = colour("waiting", {
      category: NO_SEASON,
      highlight: { status: "never" },
      addedOn: NEW_QUEUE_START,
      sizes: strongSizes(0),
    });
    const stronger = colour("stronger", {
      category: NO_SEASON,
      highlight: { status: "never" },
      addedOn: addDays(date, -3),
      sizes: strongSizes(3),
    });
    expect(scoreOffer(stronger, "38", date).score).toBeGreaterThan(
      scoreOffer(waiting, "38", date).score,
    );
    expect(
      pickProposals([stronger, waiting], date).fresh.map((p) => p.colourId),
    ).toEqual(["waiting", "stronger"]);
  });

  it("applies the one-colour-per-model rule separately in each group", () => {
    const sameModel = (id: string, make: typeof fresh, orders: number) => ({
      ...make(id, orders),
      model: "Lavora",
    });
    const result = pickProposals(
      [
        sameModel("n1", fresh, 5),
        sameModel("n2", fresh, 4),
        { ...fresh("n3", 1), model: "Other" },
        sameModel("p1", proven, 5),
        sameModel("p2", proven, 4),
        { ...proven("p3", 1), model: "Other" },
      ],
      TODAY,
    );
    // A new colour of Lavora does not block a proven one. Within a group the second Lavora goes last.
    expect(result.fresh.map((p) => p.colourId)).toEqual(["n1", "n3", "n2"]);
    expect(result.proven.map((p) => p.colourId)).toEqual(["p1", "p3", "p2"]);
  });

  it("gives colours of one model different sizes, also across groups", () => {
    const lavora = (c: ReturnType<typeof colour>) => ({
      ...c,
      model: "Lavora",
      sizes: c.sizes.map((s) => (s.size === "38" ? { ...s, orders: 3 } : s)),
    });
    const result = pickProposals(
      [lavora(fresh("n1")), lavora(proven("p1")), lavora(proven("p2"))],
      TODAY,
    );
    const sizes = [...result.fresh, ...result.proven].map((p) => p.size);
    expect(sizes[0]).toBe("38");
    expect(new Set(sizes).size).toBe(3);
  });

  it("returns the same proposals for any order of the input, also for ties", () => {
    const colours = many("n", 25, fresh);
    const forward = pickProposals(colours, TODAY);
    const backward = pickProposals([...colours].reverse(), TODAY);
    expect(backward).toEqual(forward);
    expect(forward.fresh).toHaveLength(12);
  });
});
