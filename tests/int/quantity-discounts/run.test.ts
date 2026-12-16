import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as job } from "@/app/api/jobs/quantity-discounts/route";
import { getQuantityDiscountsSettings } from "@/modules/quantity-discounts/server/queries";
import {
  setPercentage,
  startRun,
  takeOver,
} from "@/modules/quantity-discounts/server/service";
import type { Actor } from "@/server/auth/permissions";
import { readItems } from "@/server/background-actions/store";
import { adminDB } from "@/server/firebase";
import {
  type DiscountFault,
  type DiscountRequest,
  fake,
} from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { isolateTests } from "../../support/intTests";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis, testRedis } from "../../support/redis";
import { callRouteWithRequest, type RouteHandler } from "../../support/route";

const LOCK_KEY = "quantity-discounts:lock";
const PROMOTIONS = "/sale/loyalty/promotions";
const system: Actor = { kind: "system", name: "qstash" };
const REFUSED = { status: 422, code: "Refused", userMessage: "Odmowa" };

const realSetTimeout = globalThis.setTimeout;

isolateTests();
beforeEach(async () => {
  await flushRedis();
  await connectFakeAllegro();
  for (const method of ["error", "log"] as const)
    vi.spyOn(console, method).mockImplementation(() => {});
  // The waits for Allegro take no time.
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    run: (...args: unknown[]) => void,
    ms?: number,
    ...args: unknown[]
  ) =>
    realSetTimeout(
      run,
      ms === 5_000 || ms === 3_000 ? 0 : ms,
      ...args,
    )) as typeof setTimeout);
  await settings({ enabled: true });
});

const settings = (data: object) =>
  adminDB.collection("quantityDiscountSettings").doc("main").set(data);

/** Active offers by category. An offer that is not here has ended. */
function setOffers(byCategory: Record<string, string[]>): void {
  fake.promotions.offers = Object.entries(byCategory).flatMap(
    ([categoryId, ids]) =>
      ids.map((id) => ({
        id,
        name: `Oferta ${id}`,
        category: { id: categoryId },
        stock: { available: 1 },
      })),
  );
}

/** A delivery of a signed message. Without `messageId` a new night. */
async function deliver(
  messageId = `night-${Math.random()}`,
  retried = 0,
  body: { runId?: string } = {},
): Promise<number> {
  const res = await callRouteWithRequest(
    job as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/jobs/quantity-discounts",
      body,
      undefined,
      { messageId, retried },
    ),
  );
  return res.status;
}

/** The lists of the discounts at Allegro, each sorted. */
const lists = () =>
  [...fake.quantityDiscounts.all.values()]
    .map(({ offerIds }) => [...offerIds].sort().join(" "))
    .sort();

const writes = () =>
  fake.requests
    .filter(({ method, url }) => url.startsWith(PROMOTIONS) && method !== "GET")
    .map(({ method }) => method);

/** What "Akcje w tle" shows about the task. */
const report = async () => (await readItems("system:quantity-discounts"))[0];

const lastRun = async () =>
  (await getQuantityDiscountsSettings(system)).lastRun;

const managed = async (categoryId: string) =>
  (await adminDB.collection("quantityDiscounts").doc(categoryId).get()).data();

/** The first matching request gets the fault, the others work. */
function failOnce(
  matches: (request: DiscountRequest) => boolean,
  fault: DiscountFault,
): void {
  let used = false;
  fake.quantityDiscounts.fault = (request) => {
    if (used || !matches(request)) return undefined;
    used = true;
    return fault;
  };
}

const isPost = ({ method }: DiscountRequest) => method === "POST";
const works = () => {
  fake.quantityDiscounts.fault = () => undefined;
};

/** Category 1 with a managed discount on 11 and 12, and then a new offer 13. */
async function withNewOffer(): Promise<void> {
  setOffers({ "1": ["11", "12"] });
  expect(await deliver()).toBe(200);
  setOffers({ "1": ["11", "12", "13"] });
  fake.requests.length = 0;
}

describe("a run of quantity discounts", () => {
  it("writes nothing without a change, when a list cannot be read whole, and in the night of a switched off automation", async () => {
    setOffers({ "1": ["11", "12"], "2": ["21", "22", "23"], "3": ["31"] });
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual(["11 12", "21 22 23"]);
    expect(await lastRun()).toMatchObject({ created: 2, unchanged: 1 });

    fake.requests.length = 0;
    expect(await deliver()).toBe(200);
    expect(writes()).toEqual([]);
    expect(await lastRun()).toMatchObject({ created: 0, unchanged: 3 });

    // Now there is something to do.
    setOffers({ "1": ["11", "12", "13"], "2": ["21", "22", "23"] });
    const down: DiscountFault = {
      carriedOut: false,
      reply: { status: 503, code: "down" },
    };
    const failures: [string, () => void][] = [
      ["offers", () => fake.promotions.failPaths.add("/sale/offers")],
      [
        "number of offers",
        () => {
          fake.promotions.offersTotalExtra = 1;
        },
      ],
      [
        "the category of an offer",
        () => {
          fake.promotions.offers.push({ id: "99", name: "Oferta 99" });
        },
      ],
      [
        "one type of discounts",
        () => failOnce(({ method }) => method === "GET", down),
      ],
    ];
    for (const [name, breakIt] of failures) {
      breakIt();
      expect(await deliver(), name).toBe(500);
      expect(writes(), name).toEqual([]);
      expect((await lastRun())?.error, name).toMatch(/\.$/);
      expect((await report())?.reason, name).toBe((await lastRun())?.error);
      fake.promotions.failPaths.clear();
      fake.promotions.offersTotalExtra = 0;
      setOffers({ "1": ["11", "12", "13"], "2": ["21", "22", "23"] });
      works();
    }

    await settings({ enabled: false });
    fake.requests.length = 0;
    expect(await deliver()).toBe(200);
    expect(fake.requests).toEqual([]);
    expect(await lastRun()).toBeNull();
    expect(await report()).toBeDefined();
  });

  it("ends with one managed discount after an interruption at any step of a rebuild", async () => {
    const lost = (carriedOut: boolean): DiscountFault => ({
      carriedOut,
      reply: "lost",
    });
    const cases: {
      name: string;
      fault: (request: DiscountRequest) => Promise<DiscountFault | undefined>;
      /** The discounts after the interrupted delivery, and what the next one sends. */
      left: string[];
      next: string[];
      /** Undefined: no report, because another run holds the lock. */
      reason?: RegExp;
    }[] = [
      {
        // Like a server that dies: nothing more is written. Meanwhile somebody else took the lock.
        name: "after DELETE",
        fault: async ({ method }) => {
          if (method === "DELETE") await testRedis().set(LOCK_KEY, "x:running");
          return undefined;
        },
        left: [],
        next: ["POST"],
      },
      {
        name: "after POST, before the result is saved",
        fault: async ({ method }) => {
          if (method === "POST") await testRedis().set(LOCK_KEY, "x:running");
          return undefined;
        },
        left: ["11 12 13"],
        next: [],
      },
      {
        name: "POST carried out without an answer, then Allegro is down",
        fault: async ({ method }) => {
          if (method === "POST") return lost(true);
          return method === "GET" && writes().length === 2
            ? lost(false)
            : undefined;
        },
        left: ["11 12 13"],
        next: [],
        reason: /^BEZ RABATU: 1 \(Allegro nie odpowiedziało/,
      },
      {
        name: "POST lost on its way",
        fault: async (request) => (isPost(request) ? lost(false) : undefined),
        left: [],
        next: ["POST"],
        reason: /^BEZ RABATU: 1 \(/,
      },
      {
        name: "DELETE lost on its way",
        fault: async ({ method }) =>
          method === "DELETE" ? lost(false) : undefined,
        left: ["11 12"],
        next: ["DELETE", "POST"],
        reason: /^Nieudane: 1 \(/,
      },
    ];
    for (const { name, fault, left, next, reason } of cases) {
      fake.quantityDiscounts.all.clear();
      await adminDB.collection("quantityDiscounts").doc("1").delete();
      await flushRedis();
      await withNewOffer();
      const before = await lastRun();

      fake.quantityDiscounts.fault = fault;
      expect(await deliver("msg", 0), name).toBe(500);
      expect(lists(), name).toEqual(left);
      if (reason) expect((await report())?.reason, name).toMatch(reason);
      else {
        expect(await report(), name).toBeUndefined();
        // It belongs to the run that has the lock.
        expect(await lastRun(), name).toEqual(before);
        expect(await managed("1"), name).toHaveProperty("pending");
      }

      works();
      await testRedis().del(LOCK_KEY);
      fake.requests.length = 0;
      expect(await deliver("msg", 1), name).toBe(200);
      expect(writes(), name).toEqual(next);
      expect(lists(), name).toEqual(["11 12 13"]);
      expect(await report(), name).toBeUndefined();
      expect(await managed("1"), name).toMatchObject({
        promotionIds: [...fake.quantityDiscounts.all.keys()],
      });
    }

    // Found within the same run.
    fake.quantityDiscounts.all.clear();
    failOnce(isPost, lost(true));
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual(["11 12 13"]);
    fake.requests.length = 0;
    expect(await deliver()).toBe(200);
    expect(writes()).toEqual([]);
  });

  it("after a refusal brings back the last accepted list or reports the category without a discount, and goes on with the others", async () => {
    setOffers({ "1": ["11", "12", "14"], "2": ["21", "22"] });
    expect(await deliver()).toBe(200);
    // 14 has ended, 13 is the offer that Allegro does not want and does not name.
    setOffers({ "1": ["11", "12", "13"], "2": ["21", "22", "23"] });
    fake.quantityDiscounts.fault = ({ method, offerIds }) =>
      method === "POST" && offerIds.includes("13")
        ? { carriedOut: false, reply: REFUSED }
        : undefined;
    // The answer is for good, so QStash does not try again tonight.
    expect(await deliver("msg", 0)).toBe(200);
    expect(lists()).toEqual(["11 12", "21 22 23"]);
    expect(await lastRun()).toMatchObject({ rebuilt: 1, failed: 1 });
    expect((await report())?.reason).toBe("Nieudane: 1 (Allegro: „Odmowa”)");

    // Only 11 is left of the accepted list, and one offer makes no discount.
    setOffers({ "1": ["11", "13", "15"], "2": ["21", "22", "23"] });
    fake.quantityDiscounts.fault = ({ method, offerIds }) =>
      method === "POST" && offerIds.includes("13")
        ? {
            carriedOut: false,
            // Names the whole list, so it says nothing about a single offer.
            reply: { ...REFUSED, userMessage: "Zła lista 11, 13, 15" },
          }
        : undefined;
    expect(await deliver("msg", 1)).toBe(500);
    expect(lists()).toEqual(["21 22 23"]);
    expect((await report())?.reason).toBe(
      "BEZ RABATU: 1 (Allegro: „Zła lista 11, 13, 15”)",
    );
    // A discount that a person creates now is not ours.
    expect(await managed("1")).not.toHaveProperty("pending");

    // A failure of the next delivery does not hide it.
    works();
    fake.promotions.failPaths.add("/sale/offers");
    expect(await deliver("msg", 2)).toBe(500);
    expect((await report())?.reason).toMatch(/^BEZ RABATU: 1 \(/);
    fake.promotions.failPaths.clear();

    expect(await deliver("msg", 3)).toBe(200);
    expect(lists()).toEqual(["11 13 15", "21 22 23"]);
    expect(await report()).toBeUndefined();
  });

  it("starts no more rebuilds once a category lost its discount because Allegro takes no new ones", async () => {
    setOffers({ "1": ["11", "12"], "2": ["21", "22"], "3": ["31", "32"] });
    expect(await deliver()).toBe(200);
    await settings({ enabled: true, percentage: 20 });
    fake.quantityDiscounts.fault = (request) =>
      isPost(request)
        ? { carriedOut: false, reply: { status: 429, code: "TooMany" } }
        : undefined;
    expect(await deliver("msg", 0)).toBe(500);
    expect(lists()).toEqual(["21 22", "31 32"]);
    expect((await report())?.reason).toMatch(
      /^BEZ RABATU: 1 \(.*Allegro nie przyjmuje nowych rabatów/,
    );
    works();
    expect(await deliver("msg", 1)).toBe(200);
    expect(lists()).toEqual(["11 12", "21 22", "31 32"]);
  });

  it("recognises its own discount that Allegro created only after the next delivery had read the list", async () => {
    await withNewOffer();
    fake.quantityDiscounts.fault = (request) =>
      isPost(request) ? { carriedOut: false, reply: "lost" } : undefined;
    expect(await deliver("msg", 0)).toBe(500);
    fake.quantityDiscounts.fault = (request) => {
      if (isPost(request) && fake.quantityDiscounts.all.size === 0)
        fake.quantityDiscounts.all.set("late", {
          id: "late",
          percentage: 15,
          offerIds: request.offerIds,
          createdAt: new Date().toISOString(),
        });
      return undefined;
    };
    expect(await deliver("msg", 1)).toBe(200);
    expect(lists()).toEqual(["11 12 13"]);
    expect(await managed("1")).toMatchObject({ promotionIds: ["late"] });
  });

  it("starts no category after 4 minutes, and names the categories without a discount first in a reason of 300 characters", async () => {
    setOffers({ "1": ["11", "12"], "2": ["21", "22"] });
    const now = Date.now();
    const clock = vi.spyOn(Date, "now");
    fake.quantityDiscounts.fault = (request) => {
      if (isPost(request)) clock.mockReturnValue(now + 5 * 60_000);
      return undefined;
    };
    const status = await deliver("msg", 0);
    clock.mockRestore();
    expect(status).toBe(500);
    expect(lists()).toEqual(["11 12"]);
    expect((await report())?.reason).toMatch(
      /^BEZ RABATU: 2 \(czeka na przebieg\)\. .*ponad 4 minuty/,
    );
    works();
    expect(await deliver("msg", 1)).toBe(200);
    expect(lists()).toEqual(["11 12", "21 22"]);

    // Category 1 keeps its discount, and 60 new ones get none.
    const many = Array.from({ length: 60 }, (_, i) => String(1000 + i));
    setOffers({
      "1": ["11", "12", "13"],
      ...Object.fromEntries(many.map((id) => [id, [`${id}1`, `${id}2`]])),
    });
    fake.quantityDiscounts.fault = ({ method }) =>
      method === "GET" ? undefined : { carriedOut: false, reply: REFUSED };
    expect(await deliver()).toBe(500);
    const reason = (await report())?.reason ?? "";
    expect(reason).toMatch(
      /^BEZ RABATU: 1000, 1001, .* i \d+ (inne|innych)\. Nieudane: 1$/,
    );
    expect(reason.length).toBeLessThanOrEqual(300);
  });

  it("leaves out an offer that Allegro names or that has just ended, without a rebuild in the next night", async () => {
    await withNewOffer();
    fake.quantityDiscounts.fault = ({ method, offerIds }) => {
      if (method === "DELETE") setOffers({ "1": ["11", "12", "13", "15"] });
      return isPost({ method, offerIds }) && offerIds.includes("13")
        ? {
            carriedOut: false,
            reply: {
              ...REFUSED,
              userMessage: "Oferta 13 bierze udział w Strefie Okazji, kod 99",
            },
          }
        : undefined;
    };
    setOffers({ "1": ["11", "12", "13", "14", "15"] });
    // The refusal of 13 comes first, then Allegro refuses 14, which has ended in the meantime.
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual(["11 12 15"]);
    expect(await managed("1")).toMatchObject({
      skipped: [
        {
          offerId: "13",
          reason: "Allegro: „Oferta 13 bierze udział w Strefie Okazji, kod 99”",
        },
      ],
    });

    fake.requests.length = 0;
    expect(await deliver()).toBe(200);
    expect(writes()).toEqual([]);

    // Never a list with one offer: Allegro would create another type of discount.
    setOffers({ "2": ["13", "21"] });
    fake.quantityDiscounts.all.clear();
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual([]);
  });

  it("moves an offer to the discount of its new category only after the old one gave it back", async () => {
    setOffers({ "1": ["11", "12"], "2": ["21", "22", "23"] });
    expect(await deliver()).toBe(200);
    setOffers({ "1": ["11", "12", "23"], "2": ["21", "22"] });
    failOnce(({ method }) => method === "DELETE", {
      carriedOut: false,
      reply: REFUSED,
    });
    fake.requests.length = 0;
    expect(await deliver("msg", 0)).toBe(500);
    expect(writes()).toEqual(["DELETE"]);
    expect(lists()).toEqual(["11 12", "21 22 23"]);
    expect(await lastRun()).toMatchObject({ failed: 2 });
    expect(await managed("2")).not.toHaveProperty("pending");

    expect(await deliver("msg", 1)).toBe(200);
    expect(lists()).toEqual(["11 12 23", "21 22"]);

    // Two categories that swap their offers do not wait for each other.
    setOffers({ "1": ["11", "12", "22"], "2": ["21", "23", "24"] });
    expect(await deliver("msg-2", 0)).toBe(500);
    await deliver("msg-2", 1);
    expect(await deliver("msg-2", 2)).toBe(200);
    expect(lists()).toEqual(["11 12 22", "21 23 24"]);
  });

  it("works once at a time: a second run, the settings and a take-over are refused", async () => {
    setOffers({ "1": ["11", "12"] });
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    fake.promotions.gates.set("/sale/offers", gate);
    fake.mode.qstash = "ok";
    await startRun(system);
    const body = fake.qstashMessages[0] as { runId: string };
    await expect(startRun(system)).rejects.toThrow("Trwa uruchomienie");
    expect(await deliver("night")).toBe(500);

    // QStash may deliver the same message twice, so both carry the id of the queued run.
    const deliveries = [deliver("panel", 0, body), deliver("panel", 0, body)];
    expect(await Promise.race(deliveries)).toBe(500);
    expect((await getQuantityDiscountsSettings(system)).running).toBe(true);
    await expect(setPercentage(system, { percentage: 20 })).rejects.toThrow(
      "Trwa uruchomienie",
    );
    await expect(takeOver(system, { categoryIds: ["1"] })).rejects.toThrow(
      "Trwa uruchomienie",
    );
    release();
    expect((await Promise.all(deliveries)).sort()).toEqual([200, 500]);
    expect(writes()).toEqual(["POST"]);
    expect(await report()).toBeUndefined();
    expect((await getQuantityDiscountsSettings(system)).running).toBe(false);

    fake.mode.qstash = "down";
    await expect(startRun(system)).rejects.toThrow("Nie udało się uruchomić");
    expect((await getQuantityDiscountsSettings(system)).running).toBe(false);
  });

  it("stops a delivery that lost its lock to the next delivery of the same message", async () => {
    await withNewOffer();
    const body = { runId: "0b5c5a52-6c1e-4b6e-9a53-0f5a3d1f7c11" };
    let release = () => {};
    let second: Promise<number> | undefined;
    fake.quantityDiscounts.fault = async ({ method }) => {
      if (method !== "DELETE" || second) return undefined;
      // The first delivery hangs here until its lock expires and QStash delivers the message again.
      await testRedis().del(LOCK_KEY);
      fake.promotions.gates.set(
        "/sale/offers",
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      );
      second = deliver("msg", 1, body);
      await vi.waitFor(async () =>
        expect(await testRedis().exists(LOCK_KEY)).toBe(1),
      );
      return undefined;
    };
    expect(await deliver("msg", 0, body)).toBe(500);
    expect(writes()).toEqual(["DELETE"]);
    release();
    expect(await second).toBe(200);
    expect(writes()).toEqual(["DELETE", "POST"]);
    expect(lists()).toEqual(["11 12 13"]);
  });

  it("replaces a manual discount only after it was taken over", async () => {
    setOffers({ "1": ["11", "12", "13"], "2": ["21", "22"] });
    const manual = (id: string, offerIds: string[]) =>
      fake.quantityDiscounts.all.set(id, {
        id,
        percentage: 20,
        offerIds,
        createdAt: "2026-01-01T00:00:00.000Z",
      });
    manual("manual", ["11", "12"]);
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual(["11 12", "21 22"]);

    expect(await takeOver(system, { categoryIds: ["1", "2"] })).toEqual({
      categoryIds: ["1"],
    });
    expect(await managed("1")).toMatchObject({
      promotionIds: ["manual"],
      takenOver: true,
      acceptedOfferIds: ["11", "12"],
    });
    expect(await deliver()).toBe(200);
    expect(lists()).toEqual(["11 12 13", "21 22"]);
    expect(await managed("1")).toMatchObject({ takenOver: false });
  });
});
