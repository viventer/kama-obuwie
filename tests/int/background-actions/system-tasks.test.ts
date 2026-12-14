import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIONS_KEY,
  readItems,
  readSummaries,
} from "@/server/background-actions/store";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro, importAllegroOrders } from "../../drivers/orders";
import { flushRedis, testRedis } from "../../support/redis";

beforeEach(async () => {
  await flushRedis();
  await connectFakeAllegro();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

const entries = async () =>
  (await readSummaries()).map(({ id, state, repeats, title }) => ({
    id,
    state,
    repeats,
    title,
  }));

// The rule "one repeat per run, not per redelivery" of the offers and GMC syncs is checked in store.test.ts: their real
// services cannot fail here (the offers listing swallows Allegro errors, Google is not faked).
describe("automatic task reports", () => {
  it("a failed import of Allegro orders is one entry, one repeat per call, and a good import removes it", async () => {
    fake.mode.allegroEvents = "down";
    expect(await importAllegroOrders()).toBe(500);
    expect(await importAllegroOrders()).toBe(500);
    expect(await entries()).toEqual([
      {
        id: "system:allegro-orders",
        state: "failed",
        repeats: 2,
        title: "Pobieranie zamówień z Allegro",
      },
    ]);
    const [item] = await readItems("system:allegro-orders");
    expect(item?.reason).toContain("Błąd podczas pobierania zdarzeń z Allegro");

    fake.mode.allegroEvents = "ok";
    expect(await importAllegroOrders()).toBe(200);
    expect(await entries()).toEqual([]);
  });

  it("a failure of the report does not change the result of the import", async () => {
    // The list of actions cannot be written: a hash command on a string key fails.
    await testRedis().set(ACTIONS_KEY, "not a hash");
    expect(await importAllegroOrders()).toBe(200);
    fake.mode.allegroEvents = "down";
    expect(await importAllegroOrders()).toBe(500);
  });
});
