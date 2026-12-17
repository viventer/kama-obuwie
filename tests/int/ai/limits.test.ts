import { Query } from "firebase-admin/firestore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { getProposals } from "@/modules/ai/server/queries";
import { AI_LIMITS, periodOf } from "@/server/ai/limits";
import { AI_MODELS } from "@/server/ai/models";
import { requestProposal } from "@/server/ai/service";
import { defineAiTask } from "@/server/ai/task";
import type { Actor } from "@/server/auth/permissions";
import {
  COMPANY_LIMIT,
  jobOf,
  loseCounters,
  money,
  panelUser,
  pastUsage,
  runTask,
  setTime,
  startQstash,
  usageLog,
  watchLogs,
} from "../../drivers/ai";
import { fake } from "../../drivers/fakeServices";
import { wipeAll } from "../../support/firebase";
import { isolateTests } from "../../support/intTests";

/** Reserves 0.30 USD and a little: two attempts of 5 million tokens of the demo model. */
const task = defineAiTask({
  id: "DEMO.expensive",
  feature: "DEMO",
  version: 1,
  model: "demo",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 5_000_000,
  system: "System",
  build: (input: { text: string }) => ({ prompt: input.text }),
  output: () => z.object({ text: z.string() }),
});
const system: Actor = { kind: "system", name: "qstash" };
/** An image of F5: reserves `AI_MODELS.photos.perImage`. */
const photo = defineAiTask({
  id: "DEMO.photo",
  feature: "DEMO",
  version: 1,
  model: "photos",
  kind: "image",
  zeroDataRetention: false,
  timeoutMs: 180_000,
  system: "System",
  build: (input: { text: string }) => ({ prompt: input.text }),
  size: () => "1280x1280" as const,
  record: (input: { text: string }) => input,
});
const PER_IMAGE = AI_MODELS.photos.perImage;

let anna: Actor;
let kasia: Actor;

isolateTests();
beforeEach(async () => {
  startQstash();
  watchLogs();
  anna = await panelUser("Anna");
  kasia = await panelUser("Kasia");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

let field = 0;
const request = (actor: Actor) => {
  field += 1;
  return requestProposal(actor, task, `limits_${field}`, { text: "Prompt" });
};
const outcome = async (actor: Actor) => {
  const result = await request(actor);
  return result.status === "LIMIT" ? result.scope : result.status;
};
const requestPhoto = (actor: Actor) => {
  field += 1;
  return requestProposal(actor, photo, `limits_${field}`, { text: "But" });
};
const photoOutcome = async (actor: Actor) => {
  const result = await requestPhoto(actor);
  return result.status === "LIMIT" ? result.scope : result.status;
};

describe("AI limits", () => {
  it("the day and the month start at midnight in Poland, also when the clocks change and at the end of the year", () => {
    const resets = (iso: string) => {
      const { day, month, resetsAt } = periodOf(new Date(iso));
      return [day, month, resetsAt.user, resetsAt.company];
    };
    expect([
      resets("2026-12-31T22:59:59.000Z"),
      resets("2026-12-31T23:00:00.000Z"),
      resets("2026-03-28T23:30:00.000Z"),
      resets("2026-10-25T12:00:00.000Z"),
    ]).toEqual([
      [
        "2026-12-31",
        "2026-12",
        "2026-12-31T23:00:00.000Z",
        "2026-12-31T23:00:00.000Z",
      ],
      [
        "2027-01-01",
        "2027-01",
        "2027-01-01T23:00:00.000Z",
        "2027-01-31T23:00:00.000Z",
      ],
      [
        "2026-03-29",
        "2026-03",
        "2026-03-29T22:00:00.000Z",
        "2026-03-31T22:00:00.000Z",
      ],
      [
        "2026-10-25",
        "2026-10",
        "2026-10-25T23:00:00.000Z",
        "2026-10-31T23:00:00.000Z",
      ],
    ]);
  });

  it("parallel requests never take more than the monthly budget, and the refused ones do not call the model (K1)", async () => {
    await pastUsage(kasia, 48.5);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => request(anna)),
    );
    const started = results.filter((r) => r.status === "GENERATING");
    const refused = results.filter((r) => r.status === "LIMIT");
    expect(started).toHaveLength(4);
    expect(refused).toHaveLength(16);
    expect(refused.every((r) => r.scope === "COMPANY")).toBe(true);
    const before = await money(anna);
    expect((before.spent ?? 0) + before.reserved).toBeLessThanOrEqual(
      COMPANY_LIMIT,
    );

    fake.aiCostUsd = "0.29";
    await Promise.all(started.map((r) => runTask(jobOf(r), task)));
    expect(fake.aiRequests).toHaveLength(4);
    expect(await money(anna)).toEqual({
      spent: 48_500_000 + 4 * 290_000,
      userSpent: 4 * 290_000,
      calls: 4,
      reserved: 0,
      reservations: 0,
    });
  });

  it("stops the person, the System or the company until the next Polish day or month (K2, K3, K6)", async () => {
    // 22:30 UTC is 23:30 in Poland in winter.
    const day = "2027-01-14T22:30:00.000Z";
    const nextDay = "2027-01-14T23:00:00.000Z";
    const monthEnd = "2027-01-31T22:59:59.000Z";
    const nextMonth = "2027-01-31T23:00:00.000Z";
    const cases = [
      {
        name: "the person spent 5 USD",
        past: () => pastUsage(anna, 5),
        at: day,
        next: nextDay,
        expected: ["USER", "GENERATING", "GENERATING"],
      },
      {
        name: "the person made 200 calls",
        past: () => pastUsage(anna, 0.1, 200),
        at: day,
        next: nextDay,
        expected: ["USER", "GENERATING", "GENERATING"],
      },
      {
        name: "199 calls leave one",
        past: () => pastUsage(anna, 0.1, 199),
        at: day,
        next: nextDay,
        expected: ["GENERATING", "GENERATING", "GENERATING"],
      },
      {
        name: "the System spent 6 USD, which is no limit for it",
        past: () => pastUsage(system, 6),
        at: day,
        next: nextDay,
        expected: ["GENERATING", "GENERATING", "GENERATING"],
      },
      {
        name: "the System made 200 calls",
        past: () => pastUsage(system, 0.1, 200),
        at: day,
        next: nextDay,
        expected: ["GENERATING", "GENERATING", "USER"],
      },
      {
        name: "the company spent 50 USD, part of it by the System",
        past: async () => {
          await pastUsage(system, 46);
          await pastUsage(kasia, 4);
        },
        at: monthEnd,
        next: nextMonth,
        expected: ["COMPANY", "COMPANY", "COMPANY"],
      },
    ];
    const actors = [anna, kasia, system];
    const seen: Record<string, string[]> = {};
    const later: Record<string, string[]> = {};
    for (const { name, past, at, next } of cases) {
      await wipeAll();
      setTime(at);
      await past();
      seen[name] = [];
      for (const actor of actors) seen[name].push(await outcome(actor));
      setTime(next);
      later[name] = [];
      for (const actor of actors) later[name].push(await outcome(actor));
    }
    expect(seen).toEqual(
      Object.fromEntries(cases.map((c) => [c.name, c.expected])),
    );
    expect(later).toEqual(
      Object.fromEntries(
        cases.map((c) => [c.name, Array(3).fill("GENERATING")]),
      ),
    );
  });

  it("shows what is left from 80% of the budget and when the limits start again", async () => {
    setTime("2026-12-15T12:00:00.000Z");
    await pastUsage(kasia, 39.99);
    expect((await getProposals(anna, ["x"])).limits).toEqual({
      user: "OK",
      company: "OK",
      remainingUsd: null,
      // Past the threshold of images (F5).
      images: "LIMIT",
      imagesRemainingUsd: 0,
      resetsAt: {
        user: "2026-12-15T23:00:00.000Z",
        company: "2026-12-31T23:00:00.000Z",
      },
    });
    await request(anna); // reserves 0.30 USD
    const after = (await getProposals(anna, ["x"])).limits;
    expect(after.remainingUsd).toBeCloseTo(9.71, 2);
  });

  it("the real cost replaces the reservation, and an answer without a cost is estimated from its tokens (K4)", async () => {
    const jobId = jobOf(await request(anna));
    const { reserved } = await money(anna);
    expect(reserved).toBeGreaterThan(300_000);
    // Rounded up to a whole micro-dollar.
    fake.aiCostUsd = "0.0000022";
    await runTask(jobId, task);
    expect(await money(anna)).toMatchObject({
      spent: 3,
      calls: 1,
      reserved: 0,
    });

    // No cost in the answer: the tokens of the answer (43 and 35) at the prices of the model.
    fake.aiCostUsd = null;
    await runTask(jobOf(await request(anna)), task);
    expect((await usageLog()).map((e) => e.costSource).sort()).toEqual([
      "ESTIMATE",
      "GATEWAY",
    ]);
    expect(await money(anna)).toMatchObject({ spent: 6, calls: 2 });
  });

  it("a reservation nobody settled counts in full until the end of its day (K4)", async () => {
    setTime("2026-12-15T08:00:00.000Z");
    // 16 workers died: 4.80 USD.
    for (let i = 0; i < 16; i += 1)
      expect(await outcome(anna)).toBe("GENERATING");
    setTime("2026-12-15T20:00:00.000Z");
    expect(await outcome(anna)).toBe("USER");
    setTime("2026-12-16T08:00:00.000Z");
    expect(await outcome(anna)).toBe("GENERATING");
    expect((await money(anna)).reservations).toBe(17);
    // The first reservation of a new month clears the old ones.
    setTime("2027-01-01T08:00:00.000Z");
    await outcome(anna);
    expect((await money(anna)).reservations).toBe(1);
  });

  it("restores lost counters from the usage log, also while a call is running (K5)", async () => {
    await pastUsage(anna, 4.9);
    expect(await outcome(anna)).toBe("USER");
    await loseCounters();
    expect(await outcome(anna)).toBe("USER");

    // The counters are lost while a call is running: its cost waits in the reservations and creates no counter.
    const jobId = jobOf(await request(kasia));
    await loseCounters();
    fake.aiCostUsd = "0.2";
    await runTask(jobId, task);
    expect(await money(kasia)).toEqual({
      spent: null,
      userSpent: null,
      calls: null,
      reserved: 200_000,
      reservations: 1,
    });
    // The restored counters hold the same call from the log: counted twice, never lost.
    await request(kasia);
    expect(await money(kasia)).toMatchObject({
      spent: 5_100_000,
      userSpent: 200_000,
      calls: 1,
      reservations: 2,
    });
  });

  it("a slow restoration does not overwrite what was settled in the meantime (K5)", async () => {
    await pastUsage(system, 10);
    // Anna's request has read the log and waits before it saves the counter.
    const read = Query.prototype.get;
    let hasRead = () => {};
    let goOn = () => {};
    const waiting = new Promise<void>((resolve) => {
      hasRead = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      goOn = resolve;
    });
    vi.spyOn(Query.prototype, "get").mockImplementationOnce(async function (
      this: Query,
    ) {
      const snapshot = await read.call(this);
      hasRead();
      await gate;
      return snapshot;
    });
    const slow = request(anna);
    await waiting;

    fake.aiCostUsd = "0.25";
    await runTask(jobOf(await request(kasia)), task);
    expect((await money(kasia)).spent).toBe(10_250_000);
    goOn();
    jobOf(await slow);
    expect(await money(kasia)).toMatchObject({
      spent: 10_250_000,
      reservations: 1,
    });
  });

  it("a call that ends after midnight belongs to the day and the month it was requested in (K2, K3, K4)", async () => {
    const before = new Date("2026-12-31T22:59:30.000Z");
    setTime(before.toISOString());
    const jobId = jobOf(await request(anna));
    setTime("2026-12-31T23:00:30.000Z");
    // The counters of the new day and month exist already.
    await getProposals(anna, ["x"]);
    fake.aiCostUsd = "0.2";
    await runTask(jobId, task);
    expect(await money(anna, before)).toEqual({
      spent: 200_000,
      userSpent: 200_000,
      calls: 1,
      reserved: 0,
      reservations: 0,
    });
    expect(await money(anna)).toMatchObject({
      spent: 0,
      userSpent: 0,
      calls: 0,
    });
    expect(await usageLog()).toMatchObject([
      { month: "2026-12", day: "2026-12-31", costUsd: 0.2 },
    ]);
  });

  it("an image stops when the whole month would pass 35 USD, while a text goes on to 50 USD (F5 K14)", async () => {
    setTime("2026-12-15T12:00:00.000Z");
    const images = AI_LIMITS.imagesMonthUsd;
    await pastUsage(kasia, images - 0.05);
    // The refusal names the renewal of the monthly budget, and the panel still shows images as possible: 0.05 USD is left.
    expect(await requestPhoto(anna)).toEqual({
      status: "LIMIT",
      scope: "IMAGES",
      resetsAt: "2026-12-31T23:00:00.000Z",
    });
    expect((await getProposals(anna, ["x"])).limits).toMatchObject({
      company: "OK",
      images: "OK",
      imagesRemainingUsd: 0.05,
    });
    expect(await outcome(anna)).toBe("GENERATING");
    expect(fake.aiRequests).toHaveLength(0);

    // From 80% of the threshold the panel shows what is left for images, and at the threshold the limit.
    await wipeAll();
    await pastUsage(kasia, images * 0.8 + 1.2);
    expect((await getProposals(anna, ["x"])).limits).toMatchObject({
      images: "OK",
      imagesRemainingUsd: 5.8,
      remainingUsd: null,
    });
    // The counter of the month exists now: the next spending comes from the log of a fresh Redis.
    await pastUsage(kasia, 6);
    await loseCounters();
    expect((await getProposals(anna, ["x"])).limits).toMatchObject({
      images: "LIMIT",
      imagesRemainingUsd: 0,
      company: "OK",
    });
  });

  it("two images at once never pass the threshold together (F5 K14)", async () => {
    await pastUsage(kasia, AI_LIMITS.imagesMonthUsd - 1.5 * PER_IMAGE);
    const results = await Promise.all([requestPhoto(anna), requestPhoto(anna)]);
    expect(results.map((r) => r.status).sort()).toEqual([
      "GENERATING",
      "LIMIT",
    ]);
    const { spent, reserved } = await money(anna);
    expect((spent ?? 0) + reserved).toBeLessThanOrEqual(
      AI_LIMITS.imagesMonthUsd * 1_000_000,
    );
  });

  it("lost counters are restored from the log and the image threshold still holds (F5 K14)", async () => {
    await pastUsage(kasia, AI_LIMITS.imagesMonthUsd - 0.1);
    await loseCounters();
    expect(await photoOutcome(anna)).toBe("IMAGES");
    await loseCounters();
    expect(await outcome(anna)).toBe("GENERATING");
  });
});
