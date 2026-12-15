import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { warsawDate } from "@/modules/promotions/rules/dates";
import { startPromotionsRefresh } from "@/modules/promotions/server/service";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import {
  callRefreshJob,
  daysAgo,
  daysAhead,
  fakeCharge,
  fakeOrder,
  fakePromoOption,
  readHighlights,
  readView,
  refresh,
  seedIntent,
  seedShoeColour,
  system,
} from "../../drivers/promotions";
import { isolateTests } from "../../support/intTests";
import { flushRedis, testRedis } from "../../support/redis";

const LOCK_KEY = "promotions:refresh:lock";
const PROMO_PATH = "/sale/offers/promo-options";

isolateTests();
beforeEach(async () => {
  await flushRedis();
  await connectFakeAllegro();
  for (const method of ["error", "log", "warn"] as const)
    vi.spyOn(console, method).mockImplementation(() => {});
});

/** Three sizes with an active offer each: enough for the colour to be shown. */
const threeSizes = (first: number) => ({
  "38": { offerId: String(first), pairs: 3 },
  "39": { offerId: String(first + 1), pairs: 2 },
  "40": { offerId: String(first + 2), pairs: 4 },
});

/** Offers, orders and charges that belong to none of our colours, ahead of the real ones. */
function fakeFiller(offers: number, orders: number, charges: number): void {
  for (let i = 0; i < offers; i++) {
    fake.promotions.offers.push({
      id: `filler-${i}`,
      name: "Filler",
      stock: { available: 1, sold: 0 },
      stats: { visitsCount: 0, watchersCount: 0 },
    });
  }
  for (let i = 0; i < orders; i++)
    fakeOrder(`filler-${i}`, [{ offerId: "filler", boughtAt: daysAgo(2) }]);
  for (let i = 0; i < charges; i++) fakeCharge("filler", daysAgo(3));
}

const promoRequests = () =>
  fake.requests.filter((request) => request.url.startsWith(PROMO_PATH)).length;

describe("refreshing the data of the highlights page", () => {
  it("reads every page and keeps the previous data when a read fails or a list does not add up", async () => {
    // More than one page of offers (1000), orders (100) and charges (100): ours come on the second page.
    fakeFiller(1001, 100, 100);
    await seedShoeColour({
      code: "A1",
      colour: "czarny",
      sizes: threeSizes(1001),
    });
    fakeOrder("own-order", [{ offerId: "1001", boughtAt: daysAgo(2) }]);
    fakeCharge("1002", daysAgo(20));

    await refresh();
    const before = await readView();
    expect(before.colours).toHaveLength(1);
    const [colour] = before.colours;
    expect(colour.sizes.map((size) => size.offerId)).toEqual([
      "1001",
      "1002",
      "1003",
    ]);
    expect(colour.orders).toBe(1);
    expect(colour.highlight?.state).toBe("ended");

    const failures: [string, () => void][] = [
      ["offers", () => fake.promotions.failPaths.add("/sale/offers")],
      ["promotion options", () => fake.promotions.failPaths.add(PROMO_PATH)],
      ["orders", () => fake.promotions.failPaths.add("/order/checkout-forms")],
      [
        "billing",
        () => fake.promotions.failPaths.add("/billing/billing-entries"),
      ],
      [
        "offers total",
        () => {
          fake.promotions.offersTotalExtra = 1;
        },
      ],
    ];
    for (const [name, breakIt] of failures) {
      breakIt();
      await expect(refresh(), name).rejects.toThrow();
      fake.promotions.failPaths.clear();
      fake.promotions.offersTotalExtra = 0;

      const view = await readView();
      expect(view.data?.fetchedAt, name).toBe(before.data?.fetchedAt);
      expect(view.colours, name).toEqual(before.colours);
      expect(view.refresh.status, name).toBe("failed");
    }

    await refresh();
    const after = await readView();
    expect(after.refresh.status).toBe("idle");
    expect(after.data?.fetchedAt).not.toBe(before.data?.fetchedAt);
  });

  it("counts orders by purchase date, cancelled ones too, and an order with several sizes once", async () => {
    await seedShoeColour({
      code: "B1",
      colour: "brąz",
      sizes: threeSizes(2001),
    });
    fakeOrder("o1", [
      { offerId: "2001", boughtAt: daysAgo(5) },
      { offerId: "2002", boughtAt: daysAgo(5) },
    ]);
    fakeOrder("o2", [{ offerId: "2001", boughtAt: daysAgo(10) }], "CANCELLED");
    fakeOrder("o3", [{ offerId: "2001", boughtAt: daysAgo(3) }], "BOUGHT");
    fakeOrder("o4", [{ offerId: "2001", boughtAt: daysAgo(40) }]);
    // Three pairs in one order are one order.
    fakeOrder("o5", [{ offerId: "2003", boughtAt: daysAgo(1) }]);
    fakeOrder("o6", [{ offerId: "9999", boughtAt: daysAgo(2) }]);
    // A highlight from 45 to 35 days ago: o4 was bought during it, and it is older than the 30 days of the statistics.
    fakeCharge("2001", daysAgo(45));

    await refresh();
    const [colour] = (await readView()).colours;
    expect(colour.orders).toBe(3);
    expect(colour.sizes.map((size) => size.orders)).toEqual([2, 1, 1]);
    expect(colour.highlight).toEqual({
      state: "ended",
      endedOn: warsawDate(new Date(Date.now() - 35 * 86_400_000)),
      sales: 1,
    });
    expect(await readHighlights()).toMatchObject([
      { offerId: "2001", source: "billing", costGrosze: 590 },
    ]);

    // Nothing about the buyers reaches the database.
    const snapshots = await adminDB.collection("promotionSnapshots").get();
    const stored = JSON.stringify([
      ...snapshots.docs.map((doc) => doc.data()),
      await readHighlights(),
    ]);
    expect(stored).not.toContain("buyer-secret");
    expect(stored).not.toContain("Secret street");
  });

  it("finds every running highlight that renews for money, also one from outside the panel, and works without the billing", async () => {
    await seedShoeColour({
      code: "C1",
      colour: "czarny",
      sizes: threeSizes(3001),
    });
    await seedShoeColour({
      code: "C2",
      colour: "szary",
      sizes: threeSizes(3011),
    });
    await seedShoeColour({
      code: "C3",
      colour: "biały",
      category: { name: "łapcie", rootCategory: "obuwie męskie" },
      sizes: threeSizes(3021),
    });
    // Renews without an end, renews on a date, and one whose renewal is off.
    fakePromoOption("3001", {
      validFrom: daysAgo(2),
      validTo: null,
      nextCycleDate: null,
    });
    fakePromoOption("3011", {
      validFrom: daysAgo(5),
      validTo: daysAhead(5),
      nextCycleDate: daysAhead(5),
    });
    fakePromoOption("3012", {
      validFrom: daysAgo(5),
      validTo: daysAhead(5),
      nextCycleDate: null,
    });
    // The panel saved an intent and no background action holds the offer.
    await seedIntent("act1_3099", "3099");
    fake.promotions.billingDenied = true;

    await refresh();
    const view = await readView();
    expect(view.warnings.billingAccess).toBe(false);
    expect(view.warnings.categoriesWithoutSeason).toEqual([
      "łapcie (obuwie męskie)",
    ]);
    expect(
      Object.fromEntries(
        view.warnings.renewals.map(({ offerId, ...rest }) => [offerId, rest]),
      ),
    ).toMatchObject({
      "3001": { renewsOn: null, costGrosze: 590, source: "allegro" },
      "3011": {
        renewsOn: warsawDate(new Date(daysAhead(5))),
        costGrosze: 590,
        source: "allegro",
      },
      "3099": { source: "panel" },
    });
    expect(view.warnings.renewals).toHaveLength(3);
    expect(
      view.colours.find((c) => c.sizes[0].offerId === "3001")?.highlight,
    ).toMatchObject({
      state: "running",
      endsOn: null,
    });
  });

  it("completes the document of the panel for a running highlight without adding another or overwriting its fields", async () => {
    await seedShoeColour({
      code: "D1",
      colour: "czarny",
      sizes: threeSizes(4001),
    });
    const validFrom = new Date(Date.now() - 30_000).toISOString();
    const validTo = new Date(
      Date.parse(validFrom) + 10 * 86_400_000,
    ).toISOString();
    await seedIntent("act1_4001", "4001", {
      intentAt: new Date(Date.now() - 40_000).toISOString(),
      costGrosze: 1900,
      decidedBy: { id: "u1", name: "Ola" },
    });
    fakePromoOption("4001", { validFrom, validTo, nextCycleDate: null });
    // The charge is written about a minute later and is dated a few seconds after the request.
    fakeCharge("4001", new Date(Date.parse(validFrom) + 10_000).toISOString());

    await refresh();
    await refresh();
    expect(await readHighlights()).toMatchObject([
      {
        id: "act1_4001",
        source: "panel",
        state: "on",
        startsAt: validFrom,
        endsAt: validTo,
        expiryConfirmed: true,
        costGrosze: 1900,
        actionId: "act1",
        decidedBy: { id: "u1", name: "Ola" },
      },
    ]);
    expect((await readView()).warnings.renewals).toEqual([]);
  });

  it("keeps a highlight that the panel switched on while the refresh was reading", async () => {
    await seedShoeColour({
      code: "E1",
      colour: "czarny",
      sizes: threeSizes(5001),
    });
    let release: () => void = () => {};
    fake.promotions.gates.set(
      PROMO_PATH,
      new Promise<void>((resolve) => {
        release = resolve;
      }),
    );

    const running = refresh();
    await vi.waitFor(() => expect(promoRequests()).toBe(1));
    // Allegro was read before this: the data of the refresh says the offer is not highlighted.
    await seedIntent("act9_5002", "5002");
    release();
    await running;

    const [colour] = (await readView()).colours;
    expect(colour.sizes.map((size) => size.highlighted)).toEqual([
      false,
      true,
      false,
    ]);
    expect(colour.highlight?.state).toBe("running");
  });
});

describe("one refresh at a time", () => {
  it("refuses a second refresh and frees the lock when the job cannot be sent", async () => {
    // There is no QStash in this test: the job cannot be sent.
    await expect(startPromotionsRefresh(system)).rejects.toMatchObject({
      code: "EXTERNAL",
    });
    expect(await testRedis().get(LOCK_KEY)).toBeNull();
    expect((await readView()).refresh.status).toBe("idle");

    await testRedis().set(LOCK_KEY, "another-run:running");
    await expect(startPromotionsRefresh(system)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await testRedis().get(LOCK_KEY)).toBe("another-run:running");
  });

  it("runs once when QStash delivers the same message twice at the same time", async () => {
    await seedShoeColour({
      code: "F1",
      colour: "czarny",
      sizes: threeSizes(6001),
    });
    const runId = randomUUID();
    await testRedis().set(LOCK_KEY, `${runId}:queued`);

    const answers = await Promise.all([
      callRefreshJob({ runId }),
      callRefreshJob({ runId }, { messageId: "message-1", retried: 1 }),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect(answers.map((answer) => answer.body.skipped).sort()).toEqual([
      false,
      true,
    ]);
    expect(promoRequests()).toBe(1);
    expect(await testRedis().get(LOCK_KEY)).toBeNull();
  });

  it("does not replace newer data with a run that outlived its lock", async () => {
    await seedShoeColour({
      code: "G1",
      colour: "czarny",
      sizes: threeSizes(7001),
    });
    const runId = randomUUID();
    await testRedis().set(LOCK_KEY, `${runId}:queued`);
    let release: () => void = () => {};
    fake.promotions.gates.set(
      PROMO_PATH,
      new Promise<void>((resolve) => {
        release = resolve;
      }),
    );

    const slow = callRefreshJob({ runId });
    await vi.waitFor(() => expect(promoRequests()).toBe(1));
    // The lock expires and the night run takes the page over; only the first run is held back.
    fake.promotions.gates.delete(PROMO_PATH);
    await testRedis().del(LOCK_KEY);
    expect((await callRefreshJob()).body.saved).toBe(true);
    const newer = (await readView()).data?.fetchedAt;

    release();
    expect((await slow).body.saved).toBe(false);
    expect((await readView()).data?.fetchedAt).toBe(newer);
    // The pointer and the one part of the newer set: nothing is left of the late run.
    expect(
      await adminDB.collection("promotionSnapshots").listDocuments(),
    ).toHaveLength(2);
  });
});
