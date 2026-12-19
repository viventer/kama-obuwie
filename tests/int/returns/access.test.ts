import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as openLinkRoute } from "@/app/api/returns/link/open/route";
import { POST as requestLinkRoute } from "@/app/api/returns/link/route";
import { POST as openOrderRoute } from "@/app/api/returns/order/route";
import { getCustomerOrders } from "@/modules/returns/server/queries";
import { readOrder } from "../../drivers/orders";
import { connectFakeInpostGlobal } from "../../drivers/returns";
import { buildMockupReturns } from "../../fixtures/returns";
import { seedOrder } from "../../fixtures/seed";
import { isolateTests } from "../../support/intTests";
import { testRedis } from "../../support/redis";
import { callRoute, type RouteHandler } from "../../support/route";
import { withRequest } from "../../support/shims/next/request-context";

// `after` works only inside the Next server, like `next/headers`: the test runs the tasks itself, after the answer.
// The e-mail (K2) and InPost tracking (Z3) are written in parallel with this part.
const world = vi.hoisted(() => ({
  afterTasks: [] as (() => Promise<void>)[],
  links: [] as { to: string; url: string }[],
  parcelDates: async (_numbers: string[], _options?: { timeoutMs?: number }) =>
    new Map<string, { sentAt: null; deliveredAt: string | null }>(),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  after: (task: () => Promise<void>) => world.afterTasks.push(task),
}));
vi.mock("@/modules/returns/server/emails", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendAccessLinkEmail: async (email: { to: string; url: string }) => {
    world.links.push(email);
  },
}));
vi.mock("@/integrations/inpost/tracking", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getParcelDates: (numbers: string[], options?: { timeoutMs?: number }) =>
    world.parcelDates(numbers, options),
}));

isolateTests();

const KATE = "katarzyna.nowicka@example.com";
const KATE_ORDERS = ["B4TRW94", "E3MUL78", "K7MPX24", "W6JYL44", "X7CAN33"];
const noDates = world.parcelDates;

const post = (handler: unknown, body: unknown) =>
  callRoute(handler as RouteHandler, { method: "POST", body });
const requestLink = async (email: string) => {
  const result = await post(requestLinkRoute, { email });
  // Nothing about the e-mail may happen before the answer.
  expect(world.links).toEqual([]);
  for (const task of world.afterTasks.splice(0)) await task();
  return result;
};
const numbersIn = (context: Parameters<typeof withRequest>[0]) =>
  withRequest(context, async () =>
    (await getCustomerOrders())?.map(({ number }) => number).sort(),
  );

let logged: string;

beforeEach(async () => {
  Object.assign(world, { afterTasks: [], links: [], parcelDates: noDates });
  logged = "";
  vi.spyOn(console, "error").mockImplementation((...args) => {
    logged += args.join(" ");
  });
  connectFakeInpostGlobal();
  for (const order of buildMockupReturns().orders) {
    await seedOrder(order as Parameters<typeof seedOrder>[0]);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

it("the number and the e-mail in any letter case open only this order", async () => {
  const { status, json, context } = await post(openOrderRoute, {
    orderNumber: "k7m-px24",
    email: "KATARZYNA.Nowicka@Example.com",
  });
  expect(status).toBe(200);
  expect(await json()).toEqual({ orderId: "demo-order-K7MPX24" });
  expect(await numbersIn(context)).toEqual(["K7MPX24"]);

  expect(context.setCookies.get("returnSession")?.options).toMatchObject({
    httpOnly: true,
    sameSite: "lax",
    maxAge: 3600,
  });
  const [session] = await testRedis().keys("returns:session:*");
  expect(await testRedis().ttl(session)).toBeGreaterThan(3500);
  expect(await testRedis().ttl(session)).toBeLessThanOrEqual(3600);
  await testRedis().del(session);
  expect(await numbersIn(context)).toBeUndefined();
});

it("a wrong number, a wrong e-mail and an Allegro order get the same answer", async () => {
  const [order] = buildMockupReturns().orders;
  await seedOrder({
    ...order,
    id: "allegro-order",
    number: "ALL3GR0",
    salesChannel: "AL1",
  } as Parameters<typeof seedOrder>[0]);
  const answers = [];
  for (const body of [
    { orderNumber: "ZZZZZZ9", email: KATE },
    { orderNumber: "K7MPX24", email: "anna.wojcik@example.com" },
    { orderNumber: "ALL3GR0", email: KATE },
  ]) {
    const result = await post(openOrderRoute, body);
    expect(result.context.setCookies.size).toBe(0);
    answers.push([result.status, await result.text()]);
  }
  expect(answers[0][0]).toBe(400);
  expect(answers[1]).toEqual(answers[0]);
  expect(answers[2]).toEqual(answers[0]);
});

it("the link page answers the same for every e-mail and sends a link only to a known one", async () => {
  const unknown = await requestLink("nobody@example.com");
  expect(world.links).toEqual([]);
  expect(await testRedis().keys("returns:link:*")).toEqual([]);

  const known = await requestLink("Katarzyna.NOWICKA@example.com");
  expect([known.status, await known.text()]).toEqual([
    unknown.status,
    await unknown.text(),
  ]);
  expect(known.status).toBe(204);
  expect(world.links.map(({ to }) => to)).toEqual([KATE]);
});

it("the link opens all store orders of the e-mail once and expires after 30 minutes", async () => {
  await requestLink(KATE);
  const [address, token] = world.links[0].url.split("#");
  expect(address).toMatch(/\/info\/returns\/form\/link$/);

  const keys = await testRedis().keys("returns:link:*");
  expect(keys).toHaveLength(1);
  // Only the hash: what Redis holds does not open anything.
  expect(keys[0]).not.toContain(token);
  expect(JSON.stringify(await testRedis().get(keys[0]))).not.toContain(token);
  expect(await testRedis().ttl(keys[0])).toBeGreaterThan(29 * 60);
  expect(await testRedis().ttl(keys[0])).toBeLessThanOrEqual(30 * 60);

  // Two clicks at once: one of them gets in.
  const results = await Promise.all([
    post(openLinkRoute, { token }),
    post(openLinkRoute, { token }),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([204, 400]);
  const winner = results.find(({ status }) => status === 204)!;
  expect(await numbersIn(winner.context)).toEqual(KATE_ORDERS);
  expect((await post(openLinkRoute, { token })).status).toBe(400);
});

it("keeps the delivery date from InPost, and its failure does not stop the guest", async () => {
  const id = "demo-order-E3MUL78";
  const body = { orderNumber: "E3MUL78", email: KATE };
  const order = (await readOrder(id))!;
  const { deliveredAt: _deliveredAt, ...undelivered } = order;
  await seedOrder({ ...undelivered, id } as Parameters<typeof seedOrder>[0]);

  world.parcelDates = async () => {
    throw new Error("InPost is down");
  };
  expect((await post(openOrderRoute, body)).status).toBe(200);
  expect((await readOrder(id))?.deliveredAt).toBeUndefined();
  expect(logged).toContain("returns.deliveryDate");
  expect(logged).not.toMatch(/nowicka|E3MUL78/i);

  const deliveredAt = "2026-12-01T10:00:00.000Z";
  const asked: unknown[] = [];
  world.parcelDates = async (...args) => {
    asked.push(args);
    return new Map([["demo-parcel-E3MUL78", { sentAt: null, deliveredAt }]]);
  };
  expect((await post(openOrderRoute, body)).status).toBe(200);
  expect((await readOrder(id))?.deliveredAt).toBe(deliveredAt);
  // It is known now, so InPost is not asked again.
  expect((await post(openOrderRoute, body)).status).toBe(200);
  expect(asked).toEqual([[["demo-parcel-E3MUL78"], { timeoutMs: 2000 }]]);
});
