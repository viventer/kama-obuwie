import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as jobRoute } from "@/app/api/jobs/background-actions/route";
import { getBackgroundActions } from "@/modules/background-actions/server/queries";
import {
  confirmItem,
  markResolved,
  resolveWarning,
  retryFailed,
  retryItems,
  runSkipped,
  stopAction,
} from "@/modules/background-actions/server/service";
import {
  TEST_DATA_COLLECTION,
  testOperation,
} from "@/modules/background-actions/server/test-operation";
import type { Actor } from "@/server/auth/permissions";
import {
  addActionItems,
  startBackgroundAction,
} from "@/server/background-actions/service";
import {
  claimItem,
  readItems,
  readLocks,
  readSummary,
} from "@/server/background-actions/store";
import type {
  ActionItem,
  ItemState,
  JobMessage,
} from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { fake } from "../../drivers/fakeServices";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis } from "../../support/redis";
import { callRouteWithRequest } from "../../support/route";

// QStash drops the connection in int tests (`fake.mode.qstash`): every send fails and is swallowed, so the tests deliver the messages themselves.
const JOB_URL = "http://localhost:3000/api/jobs/background-actions";
const MINUTE = 60_000;

let anna: Actor;
let kasia: Actor;

beforeEach(async () => {
  await flushRedis();
  anna = await user("Anna");
  kasia = await user("Kasia");
});

afterEach(() => {
  vi.useRealTimers();
});

async function user(firstName: string): Promise<Actor> {
  const userId = `user-${randomUUID()}`;
  await adminDB
    .collection("users")
    .doc(userId)
    .set({ email: `${firstName.toLowerCase()}@test.local`, firstName });
  return { kind: "user", userId, role: "VERIFIED" };
}

/** Starts a test action whose item keys say what the test operation does with them. */
async function start(keys: string[], label = "Test") {
  const id = randomUUID();
  await startBackgroundAction(anna, testOperation, {
    id,
    title: "Akcja testowa",
    items: keys.map((key) => ({ key, name: `Element ${key}` })),
    settings: { label, slowMs: 0 },
  });
  return id;
}

/** Delivers a signed QStash message to the worker route, as QStash does. */
async function deliver(message: JobMessage): Promise<number> {
  const res = await callRouteWithRequest(
    jobRoute,
    signedQstashRequest(JOB_URL, message),
  );
  return res.status;
}

/** A retrying item takes no message before its time: the clock moves to `nextAttemptAt`. */
async function untilDue(actionId: string, key: string) {
  const due = (await item(actionId, key)).nextAttemptAt;
  if (due === undefined || due <= Date.now()) return;
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(due);
}

/** Delivers the next message of each key when it is due. */
async function run(actionId: string, ...keys: string[]) {
  for (const key of keys) {
    await untilDue(actionId, key);
    expect(await deliver({ kind: "item", actionId, type: "test", key })).toBe(
      200,
    );
  }
}

async function item(actionId: string, key: string): Promise<ActionItem> {
  const found = (await readItems(actionId)).find((i) => i.key === key);
  if (!found) throw new Error(`no item ${key}`);
  return found;
}

async function states(actionId: string): Promise<Record<string, ItemState>> {
  return Object.fromEntries(
    (await readItems(actionId)).map((i) => [i.key, i.state]),
  );
}

/** A worker that claimed the item and died: its claim expired 5 minutes ago. */
async function deadWorker(actionId: string, key: string) {
  await untilDue(actionId, key);
  const now = Date.now();
  const claim = await claimItem({ id: actionId, type: "test" }, key, {
    now,
    deadline: now - 5 * MINUTE,
    claimId: randomUUID(),
  });
  expect(claim.status).toBe("claimed");
}

async function refusal(call: Promise<unknown>): Promise<string> {
  const error = await call.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

describe("background actions engine", () => {
  it("finishes every item without the browser, and one failure does not stop the others (K1, K2, K5)", async () => {
    const id = await start(["ok-1", "data-2", "uncertain-3", "aborted-4"]);
    await run(id, "ok-1", "data-2", "uncertain-3", "aborted-4");

    expect(await item(id, "ok-1")).toMatchObject({
      state: "succeeded",
      result: { text: "Test: wykonano Element ok-1" },
    });
    expect(await item(id, "data-2")).toMatchObject({
      state: "data_error",
      reason: "Brak wymaganego pola w danych testowych.",
      fix: { key: "test-data-2" },
    });
    // No answer: never repeated blindly, the next attempt starts with verify.
    for (const key of ["uncertain-3", "aborted-4"])
      expect(await item(id, key)).toMatchObject({
        state: "retrying",
        verifyFirst: true,
      });

    await run(id, "uncertain-3", "aborted-4");
    expect(await item(id, "uncertain-3")).toMatchObject({
      state: "needs_check",
      attempts: 2,
      check: {
        repeatRisk: expect.any(String),
        serviceHref: expect.any(String),
        serviceIn: "w dzienniku testowym",
        serviceFrom: "z dziennika testowego",
      },
    });
    expect(await item(id, "aborted-4")).toMatchObject({ state: "succeeded" });

    // A duplicate message of a finished item changes nothing.
    await run(id, "ok-1");
    const summary = await readSummary(id);
    expect(summary).toMatchObject({
      state: "failed",
      author: { name: "Anna" },
      counts: { succeeded: 2, data_error: 1, needs_check: 1 },
    });
    // The item waiting for a check keeps its lock; the others are free.
    expect(await readLocks("test")).toEqual({ "uncertain-3": id });

    const read = await getBackgroundActions(kasia, { items: "1" });
    expect(read.actions.map((a) => a.id)).toEqual([id]);
    expect(read.nouns).toMatchObject({
      test: ["element testowy", "elementy testowe", "elementów testowych"],
    });
    expect(read.items?.[id]?.map((i) => i.key)).toEqual([
      "ok-1",
      "data-2",
      "uncertain-3",
      "aborted-4",
    ]);
  });

  it("repeats a surely failed attempt after 1 and 5 minutes, not sooner, and a data error never (K4)", async () => {
    const id = await start(["transient-1", "data-2"]);
    const cases = [
      { state: "retrying", attempts: 1, delay: 1 * MINUTE },
      { state: "retrying", attempts: 2, delay: 5 * MINUTE },
      { state: "transient_error", attempts: 3, delay: undefined },
    ];
    for (const expected of cases) {
      const before = Date.now();
      await run(id, "transient-1", "data-2");
      const after = Date.now();
      const transient = await item(id, "transient-1");
      expect(transient).toMatchObject({
        state: expected.state,
        attempts: expected.attempts,
        reason: "Usługa testowa jest chwilowo przeciążona (429).",
      });
      if (expected.delay === undefined) {
        expect(transient.nextAttemptAt).toBeUndefined();
      } else {
        expect(transient.nextAttemptAt).toBeGreaterThanOrEqual(
          before + expected.delay,
        );
        expect(transient.nextAttemptAt).toBeLessThanOrEqual(
          after + expected.delay,
        );
      }
      expect(await item(id, "data-2")).toMatchObject({
        state: "data_error",
        attempts: 1,
      });
      // A spare message before the time (a QStash redelivery, a resend after lost messages) changes nothing.
      expect(
        await deliver({
          kind: "item",
          actionId: id,
          type: "test",
          key: "transient-1",
        }),
      ).toBe(200);
      expect(await item(id, "transient-1")).toEqual(transient);
    }
  });

  it("verifies before it repeats an item whose worker died, and never goes past 3 attempts (K5, K6)", async () => {
    const id = await start(["uncertain-1", "ok-2", "transient-3"]);
    await deadWorker(id, "uncertain-1");
    await deadWorker(id, "ok-2");
    await run(id, "transient-3", "transient-3");
    await deadWorker(id, "transient-3");
    await run(id, "uncertain-1", "ok-2", "transient-3");

    expect(await states(id)).toEqual({
      // verify cannot tell and a repeat is risky: a person decides
      "uncertain-1": "needs_check",
      // verify says "not done": performed again
      "ok-2": "succeeded",
      // the third attempt died: verified, not performed a fourth time
      "transient-3": "transient_error",
    });
    expect(await item(id, "transient-3")).toMatchObject({
      reason: "Brak odpowiedzi po 3 próbach.",
    });
  });

  it("ends an action without progress of its type for an hour (K6)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = Date.now();
    const stuck = await start(["ok-1", "uncertain-2", "transient-3"]);
    // Messages of ok-1 never arrived; uncertain-2 got no answer; transient-3 failed surely once.
    await run(stuck, "uncertain-2", "transient-3");
    const busy = await start(["ok-10", "ok-11"]);
    const watchdog = {
      kind: "watchdog",
      actionId: stuck,
      type: "test",
    } as const;

    // Another action of the type progressed 10 minutes ago: the queue moves, nothing ends.
    vi.setSystemTime(t0 + 55 * MINUTE);
    await run(busy, "ok-10");
    vi.setSystemTime(t0 + 65 * MINUTE);
    // QStash is unreachable here, so the check cannot send its next run and asks to be delivered again.
    expect(await deliver(watchdog)).toBe(500);
    expect((await readSummary(stuck))?.state).toBe("running");

    vi.setSystemTime(t0 + 120 * MINUTE);
    expect(await deliver(watchdog)).toBe(200);
    expect(await states(stuck)).toEqual({
      "ok-1": "transient_error",
      "uncertain-2": "needs_check",
      "transient-3": "transient_error",
    });
    expect((await readSummary(stuck))?.state).toBe("failed");
  });

  it("retries in the same action with fresh data, the action's settings and verify first (K7, K8, rule 10)", async () => {
    const id = await start(
      ["transient-1", "data-2", "uncertain-3", "ok-4"],
      "Etykiety A",
    );
    await run(id, "transient-1", "data-2", "uncertain-3", "ok-4");
    await run(id, "transient-1", "uncertain-3", "transient-1");
    expect(await states(id)).toEqual({
      "transient-1": "transient_error",
      "data-2": "data_error",
      "uncertain-3": "needs_check",
      "ok-4": "succeeded",
    });
    await markResolved(anna, { actionId: id });

    // "Ponów nieudane": transient errors only.
    expect(await retryFailed(kasia, { actionId: id })).toEqual({
      retried: ["transient-1"],
      alreadyActive: [],
    });
    expect(await item(id, "transient-1")).toMatchObject({
      state: "waiting",
      attempts: 0,
      verifyFirst: true,
      retriedBy: { name: "Kasia" },
    });
    expect(await states(id)).toMatchObject({
      "data-2": "data_error",
      "uncertain-3": "needs_check",
    });
    // A second person retrying the same item sees who already does.
    expect(
      await retryItems(anna, { actionId: id, keys: ["transient-1"] }),
    ).toEqual({
      retried: [],
      alreadyActive: [
        { key: "transient-1", by: expect.objectContaining({ name: "Kasia" }) },
      ],
    });

    // The data was fixed: the retry reads it and keeps the settings of the action.
    await adminDB
      .collection(TEST_DATA_COLLECTION)
      .doc("data-2")
      .set({ fixed: true });
    await retryItems(kasia, { actionId: id, keys: ["data-2"] });
    await run(id, "data-2");
    expect(await item(id, "data-2")).toMatchObject({
      state: "succeeded",
      result: { text: "Etykiety A: wykonano Element data-2" },
    });

    // "Nie wykonało się, ponów": the first verify that cannot tell does not stop, the next one does.
    await retryItems(anna, { actionId: id, keys: ["uncertain-3"] });
    expect(await item(id, "uncertain-3")).toMatchObject({
      state: "waiting",
      decidedBy: { name: "Anna" },
    });
    await run(id, "uncertain-3");
    expect(await item(id, "uncertain-3")).toMatchObject({
      state: "retrying",
      attempts: 1,
    });
    await run(id, "uncertain-3");
    expect(await item(id, "uncertain-3")).toMatchObject({
      state: "needs_check",
      attempts: 2,
    });

    const summary = await readSummary(id);
    expect(summary).toMatchObject({ total: 4, counts: { succeeded: 2 } });
    expect(summary?.resolved).toBeUndefined();
  });

  it("runs items added to an action and verifies a finished one before it runs again", async () => {
    const id = randomUUID();
    const add = (actor: Actor, actionId: string, ...keys: string[]) =>
      addActionItems(actor, testOperation, {
        id: actionId,
        title: "Akcja testowa",
        items: keys.map((key) => ({ key, name: `Element ${key}` })),
        settings: { label: actionId === id ? "Pierwsza" : "Inna", slowMs: 0 },
      });
    fake.mode.qstash = "ok";
    await add(anna, id, "aborted-1");
    const [first] = fake.qstashBatched;
    await run(id, "aborted-1", "aborted-1");
    expect((await readSummary(id))?.state).toBe("succeeded");

    fake.qstashBatched.length = 0;
    expect(await add(kasia, id, "aborted-1", "ok-2")).toMatchObject({
      state: "running",
      author: { name: "Anna" },
      total: 2,
    });
    // One message per started item, and QStash must not drop the second start of an item as a duplicate.
    const sent = fake.qstashBatched.filter(({ body }) => body.kind === "item");
    expect(sent.map(({ body }) => body.key)).toEqual(["aborted-1", "ok-2"]);
    expect(sent[0]?.deduplicationId).not.toBe(first?.deduplicationId);
    expect(await refusal(add(kasia, randomUUID(), "ok-2"))).toBe("CONFLICT");
    await run(id, "aborted-1", "ok-2");
    // aborted-1 would fail again in `perform`: `verify` found it done.
    expect(await item(id, "aborted-1")).toMatchObject({
      state: "succeeded",
      attempts: 1,
    });
    expect((await readSummary(id))?.state).toBe("succeeded");
  });

  it("stops only items that never started and runs the skipped ones later (K9)", async () => {
    const id = await start(["ok-1", "transient-2", "ok-3", "aborted-4"]);
    // aborted-4: the request was cut off, so it may have been done.
    await run(id, "ok-1", "transient-2", "aborted-4");
    await stopAction(kasia, { actionId: id });
    expect(await states(id)).toEqual({
      "ok-1": "succeeded",
      "transient-2": "skipped",
      "ok-3": "skipped",
      "aborted-4": "retrying",
    });
    expect(await readSummary(id)).toMatchObject({
      state: "running",
      stopped: { by: { name: "Kasia" } },
    });
    expect(await readLocks("test")).toEqual({ "aborted-4": id });
    await run(id, "ok-3");
    expect((await item(id, "ok-3")).state).toBe("skipped");

    const outcome = await runSkipped(anna, { actionId: id });
    expect(outcome.retried.sort()).toEqual(["ok-3", "transient-2"]);
    // Their first run, not a retry by a person.
    for (const key of outcome.retried) {
      const started = await item(id, key);
      expect(started.retriedAt).toBeUndefined();
      expect(started.retriedBy).toBeUndefined();
    }
    // The uncertain item is verified before anything runs again: verify finds it done.
    await run(id, "ok-3", "aborted-4");
    expect(await states(id)).toMatchObject({
      "transient-2": "waiting",
      "ok-3": "succeeded",
      "aborted-4": "succeeded",
    });
    expect((await readSummary(id))?.stopped).toBeUndefined();
  });

  it("calls the service once when two people settle the same item at once", async () => {
    const id = await start(["warning-1", "number-2"]);
    await run(id, "warning-1", "number-2", "number-2");
    const cases = [
      {
        key: "warning-1",
        settle: (actor: Actor) =>
          resolveWarning(actor, { actionId: id, key: "warning-1" }),
      },
      {
        key: "number-2",
        settle: (actor: Actor) =>
          confirmItem(actor, {
            actionId: id,
            key: "number-2",
            number: "100002",
          }),
      },
    ];
    for (const { key, settle } of cases) {
      const results = await Promise.allSettled([settle(anna), settle(kasia)]);
      expect(results.map((r) => r.status).sort(), key).toEqual([
        "fulfilled",
        "rejected",
      ]);
      const refused = results.find((r) => r.status === "rejected");
      expect(refused?.reason, key).toMatchObject({ code: "CONFLICT" });
      const doc = await adminDB.collection(TEST_DATA_COLLECTION).doc(key).get();
      expect(doc.data()?.calls, key).toBe(1);
      expect((await item(id, key)).state, key).toBe("succeeded");
    }
  });

  it("ends the items of an operation that is no longer registered", async () => {
    // message kind → the action it is about
    const cases = { item: randomUUID(), watchdog: randomUUID() };
    for (const [kind, id] of Object.entries(cases)) {
      await startBackgroundAction(
        anna,
        { ...testOperation, type: "removed" },
        {
          id,
          title: "Akcja usuniętej funkcji",
          items: ["ok-1", "ok-2"].map((key) => ({ key, name: key })),
          settings: {},
        },
      );
      const message: JobMessage =
        kind === "item"
          ? { kind: "item", actionId: id, type: "removed", key: "ok-1" }
          : { kind: "watchdog", actionId: id, type: "removed" };
      expect(await deliver(message), kind).toBe(200);
      expect(
        (await readItems(id)).map((i) => [i.state, i.reason]),
        kind,
      ).toEqual([
        ["transient_error", "Ta operacja nie jest już dostępna."],
        ["transient_error", "Ta operacja nie jest już dostępna."],
      ]);
      expect((await readSummary(id))?.state, kind).toBe("failed");
    }
    expect(await readLocks("removed")).toEqual({});
  });

  it("accepts 'Wykonało się' only with a known number of this item (K16)", async () => {
    const id = await start(["number-7"]);
    await run(id, "number-7", "number-7");
    expect(await item(id, "number-7")).toMatchObject({
      state: "needs_check",
      check: { number: { label: "Numer testowy", pattern: "^\\d{6}$" } },
    });

    const refused = [
      { number: undefined, why: "empty" },
      { number: "1000007", why: "bad format" },
      { number: "200007", why: "unknown to the service" },
      { number: "100008", why: "of another item" },
    ];
    for (const { number, why } of refused) {
      expect(
        await refusal(
          confirmItem(kasia, { actionId: id, key: "number-7", number }),
        ),
        why,
      ).toBe("INVALID");
      expect((await item(id, "number-7")).state, why).toBe("needs_check");
      expect(await readLocks("test"), why).toEqual({ "number-7": id });
    }

    await confirmItem(kasia, {
      actionId: id,
      key: "number-7",
      number: "100 007",
    });
    expect(await item(id, "number-7")).toMatchObject({
      state: "succeeded",
      result: { text: "Numer 100007" },
      confirmedBy: { name: "Kasia" },
    });
    expect(await readLocks("test")).toEqual({});
    expect((await readSummary(id))?.state).toBe("succeeded");
  });
});
