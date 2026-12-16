import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACTIONS_KEY,
  type ActionRef,
  addItemsToAction,
  claimDecision,
  claimItem,
  clearTask,
  createActionRecord,
  emptyCounts,
  type ItemOutcome,
  markActionResolved,
  type NewAction,
  purgeOldActions,
  RETENTION_MS,
  readItems,
  readLocks,
  readSettings,
  readSummaries,
  readSummary,
  recordTaskFailure,
  retryItems,
  saveItemResult,
  stopActionItems,
  taskActionId,
} from "@/server/background-actions/store";
import type {
  ActionState,
  ActionSummary,
  ItemState,
  NewItem,
  Person,
} from "@/server/background-actions/types";
import { flushRedis, testRedis } from "../../support/redis";

const T0 = Date.parse("2026-12-11T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const ANNA = { id: "user-anna", name: "Anna" };
const KASIA = { id: "user-kasia", name: "Kasia" };

beforeEach(flushRedis);

/** The records of a new action of a type of its own, so locks of other tests do not meet it. */
function newAction(
  keys: string[],
  options: { type?: string; now?: number; id?: string } = {},
) {
  const now = options.now ?? T0;
  const ref: ActionRef = {
    id: options.id ?? randomUUID(),
    type: options.type ?? `test-${randomUUID()}`,
  };
  const action: NewAction = { ...ref, title: "Test", author: ANNA };
  const items: NewItem[] = keys.map((key) => ({
    key,
    name: `Zamówienie ${key}`,
  }));
  return { ref, record: { action, items, settings: { tags: [] }, now } };
}

async function startAction(
  keys: string[],
  options: { type?: string; now?: number } = {},
): Promise<ActionRef> {
  const { ref, record } = newAction(keys, options);
  expect((await createActionRecord(record)).status).toBe("created");
  return ref;
}

/** Claims the item and saves `outcome`, as a worker does. */
async function finish(
  ref: ActionRef,
  key: string,
  outcome: ItemOutcome,
  now = T0,
) {
  const claimId = randomUUID();
  const claim = await claimItem(ref, key, {
    now,
    deadline: now + 5 * 60_000,
    claimId,
  });
  expect(claim.status).toBe("claimed");
  const saved = await saveItemResult(ref, key, outcome, { claimId }, now);
  expect(saved.status).toBe("saved");
}

/** A person's decision, as the panel saves it: claim the item, then save with the claim. */
async function decide(
  ref: ActionRef,
  key: string,
  state: "needs_check" | "warning",
  outcome: ItemOutcome,
  by: Person,
  now = T0,
) {
  const claimId = randomUUID();
  const claim = await claimDecision(ref, key, state, {
    now,
    deadline: now + 5 * 60_000,
    claimId,
    by,
  });
  if (claim.status !== "claimed") return claim;
  return saveItemResult(
    ref,
    key,
    outcome,
    { states: [state], by, claimId },
    now,
  );
}

/** Counters equal the items counted by state, and exactly the active and needs_check items hold a lock of this action. */
async function expectConsistent(ref: ActionRef): Promise<ActionSummary> {
  const [summary, items, locks] = await Promise.all([
    readSummary(ref.id),
    readItems(ref.id),
    readLocks(ref.type),
  ]);
  if (!summary) throw new Error(`no summary for ${ref.id}`);
  const counted = emptyCounts();
  for (const item of items) counted[item.state] += 1;
  expect(summary.counts).toEqual(counted);
  expect(summary.total).toBe(items.length);
  const active = items
    .filter((item) =>
      ["waiting", "running", "retrying", "needs_check"].includes(item.state),
    )
    .map((item) => item.key)
    .sort();
  const locked = Object.entries(locks)
    .filter(([, id]) => id === ref.id)
    .map(([key]) => key)
    .sort();
  expect(locked).toEqual(active);
  return summary;
}

const outcome = (state: ItemOutcome["state"]): ItemOutcome => ({
  state,
  reason: state === "succeeded" ? undefined : "Allegro nie odpowiedziało",
  nextAttemptAt: state === "retrying" ? T0 + 60_000 : undefined,
});

describe("background action store", () => {
  it("runs an item once for double starts, duplicate messages and two workers at once (K3)", async () => {
    const { ref, record } = newAction(["1042", "1057"]);
    record.action.groups = [];

    // A double click: the same id twice at once creates one action; a later start returns it as it is.
    const starts = await Promise.all([
      createActionRecord(record),
      createActionRecord(record),
    ]);
    expect(starts.map((start) => start.status).sort()).toEqual([
      "created",
      "exists",
    ]);
    const again = await createActionRecord({
      ...newAction(["9999"], { id: ref.id, type: ref.type }).record,
      action: { ...record.action, title: "Other" },
    });
    expect(again).toMatchObject({
      status: "exists",
      summary: { title: "Test" },
    });
    // The script sets the counters and the state, and stores no empty array (cjson would turn it into {}).
    expect(await readSummary(ref.id)).toStrictEqual({
      id: ref.id,
      type: ref.type,
      title: "Test",
      author: ANNA,
      startedAt: T0,
      progressAt: T0,
      state: "running",
      counts: { ...emptyCounts(), waiting: 2 },
      total: 2,
    });

    // Another action with a locked item: CONFLICT with its name, and nothing of it is saved.
    const other = newAction(["2000", "1057"], { type: ref.type });
    expect(await createActionRecord(other.record)).toEqual({
      status: "conflict",
      key: "1057",
      name: "Zamówienie 1057",
      actionId: ref.id,
    });
    expect(await readSummary(other.ref.id)).toBeNull();
    expect(Object.keys(await readLocks(ref.type)).sort()).toEqual([
      "1042",
      "1057",
    ]);

    // Duplicate messages and parallel workers: one claim wins until its deadline.
    const claims = await Promise.all(
      Array.from({ length: 8 }, () =>
        claimItem(ref, "1042", {
          now: T0,
          deadline: T0 + 300_000,
          claimId: randomUUID(),
        }),
      ),
    );
    expect(claims.filter((claim) => claim.status === "claimed")).toHaveLength(
      1,
    );
    expect(claims.filter((claim) => claim.status === "busy")).toHaveLength(7);
    const winner = claims.find((claim) => claim.status === "claimed");
    if (winner?.status !== "claimed") throw new Error("no claim");
    expect(winner.settings).toEqual({ tags: [] });
    const firstClaimId = winner.item.claimId ?? "";

    // The worker died: after the deadline another one takes over and must verify first.
    const takeover = await claimItem(ref, "1042", {
      now: T0 + 300_001,
      deadline: T0 + 600_000,
      claimId: "second",
    });
    expect(takeover).toMatchObject({
      status: "claimed",
      item: { attempts: 2, verifyFirst: true },
    });

    // The late first worker cannot save over the newer attempt.
    expect(
      (
        await saveItemResult(
          ref,
          "1042",
          outcome("succeeded"),
          { claimId: firstClaimId },
          T0,
        )
      ).status,
    ).toBe("rejected");
    expect(
      (
        await saveItemResult(
          ref,
          "1042",
          outcome("succeeded"),
          { claimId: "second" },
          T0,
        )
      ).status,
    ).toBe("saved");
    // A finished item is not claimed again.
    expect(
      (
        await claimItem(ref, "1042", {
          now: T0,
          deadline: T0 + 1,
          claimId: "third",
        })
      ).status,
    ).toBe("not_claimable");

    // Two people retry the same failed item at once: it starts once, the other one sees who did it.
    await finish(ref, "1057", outcome("transient_error"));
    const retries = await Promise.all(
      [ANNA, KASIA].map((by) =>
        retryItems(ref, {
          keys: ["1057"],
          from: ["transient_error"],
          by,
          now: T0,
        }),
      ),
    );
    const retried = retries.flatMap((result) =>
      result.status === "ok" ? result.retried : [],
    );
    const told = retries.flatMap((result) =>
      result.status === "ok" ? result.alreadyActive : [],
    );
    expect(retried).toEqual(["1057"]);
    expect(told).toHaveLength(1);
    expect(told[0]?.by).toBeDefined();

    // Meanwhile another action took the failed item: the retry is a CONFLICT and changes nothing.
    await finish(ref, "1057", outcome("data_error"));
    const taker = await startAction(["1057"], { type: ref.type });
    expect(
      await retryItems(ref, {
        keys: ["1057"],
        from: ["data_error"],
        by: ANNA,
        now: T0,
      }),
    ).toEqual({
      status: "conflict",
      key: "1057",
      name: "Zamówienie 1057",
      actionId: taker.id,
    });
    expect((await readItems(ref.id))[1]?.state).toBe("data_error");
    await expectConsistent(ref);
  });

  it("keeps items, counters, locks and the action state in line with the transition tables (K17)", async () => {
    // Spec §5.2 "Stan akcji": the final item states of an action and the action state they give.
    const cases: Array<{
      items: Array<ItemState | "resolved">;
      state: ActionState;
    }> = [
      { items: ["succeeded", "waiting"], state: "running" },
      { items: ["succeeded", "retrying"], state: "running" },
      { items: ["succeeded", "succeeded"], state: "succeeded" },
      { items: ["succeeded", "data_error"], state: "failed" },
      { items: ["succeeded", "needs_check"], state: "failed" },
      { items: ["succeeded", "warning"], state: "failed" },
      { items: ["succeeded", "skipped"], state: "stopped" },
      { items: ["transient_error", "skipped"], state: "failed" },
      { items: ["data_error", "resolved"], state: "resolved" },
    ];
    const results: string[] = [];
    for (const row of cases) {
      const states = row.items.filter((s): s is ItemState => s !== "resolved");
      const ref = await startAction(states.map((_, i) => `k${i}`));
      // Finish first, stop last: "Zatrzymaj" skips only what still waits.
      for (const [i, state] of states.entries()) {
        if (state === "waiting" || state === "skipped") continue;
        if (state === "running") continue;
        await finish(ref, `k${i}`, outcome(state));
      }
      if (states.includes("skipped")) await stopActionItems(ref, ANNA, T0);
      if (row.items.includes("resolved"))
        await markActionResolved(ref.id, ANNA, T0);
      const summary = await expectConsistent(ref);
      results.push(`${row.items.join("+")} → ${summary.state}`);
    }
    expect(results).toEqual(
      cases.map((row) => `${row.items.join("+")} → ${row.state}`),
    );

    // Stop while an item runs: the action runs until it ends; a failure keeps it among the failed ones.
    const ref = await startAction(["a", "b", "c"]);
    const claimId = "run-a";
    await claimItem(ref, "a", { now: T0, deadline: T0 + 300_000, claimId });
    await finish(ref, "b", outcome("retrying"));
    expect(await stopActionItems(ref, KASIA, T0)).toMatchObject({
      status: "ok",
      skipped: 2,
      summary: { state: "running", stopped: { by: KASIA } },
    });
    await saveItemResult(ref, "a", outcome("data_error"), { claimId }, T0);
    expect((await expectConsistent(ref)).state).toBe("failed");

    // Resolved, then a retry removes the mark and locks the item again; "Uruchom pominięte" removes the stop.
    expect((await markActionResolved(ref.id, ANNA, T0)).status).toBe("ok");
    const retry = await retryItems(ref, {
      keys: ["a"],
      from: ["data_error", "transient_error", "needs_check"],
      by: ANNA,
      now: T0 + 1,
    });
    expect(retry).toMatchObject({
      status: "ok",
      retried: ["a"],
      summary: { state: "running" },
    });
    if (retry.status !== "ok") throw new Error(retry.status);
    expect(retry.summary.resolved).toBeUndefined();
    expect((await readItems(ref.id))[0]).toMatchObject({
      state: "waiting",
      attempts: 0,
      verifyFirst: true,
      retriedBy: ANNA,
    });
    expect(
      await retryItems(ref, {
        keys: [],
        from: ["skipped"],
        by: KASIA,
        now: T0 + 2,
      }),
    ).toMatchObject({ status: "ok", retried: [] });
    const skipped = await retryItems(ref, {
      keys: "all",
      from: ["skipped"],
      by: KASIA,
      now: T0 + 2,
      runSkipped: true,
    });
    if (skipped.status !== "ok") throw new Error(skipped.status);
    // "all" takes the keys in Redis hash order, which is not fixed.
    expect([...skipped.retried].sort()).toEqual(["b", "c"]);
    expect(skipped.summary.stopped).toBeUndefined();
    await expectConsistent(ref);

    // "Nie wykonało się, ponów" records who decided; "Wykonało się" settles the item without running it.
    await finish(ref, "a", outcome("needs_check"));
    await retryItems(ref, {
      keys: ["a"],
      from: ["needs_check"],
      by: KASIA,
      now: T0,
    });
    expect((await readItems(ref.id))[0]?.decidedBy).toEqual(KASIA);
    await finish(ref, "a", outcome("needs_check"));
    const confirm = await decide(
      ref,
      "a",
      "needs_check",
      { state: "succeeded", result: { text: "Numer 123" } },
      ANNA,
    );
    expect(confirm).toMatchObject({
      status: "saved",
      item: {
        state: "succeeded",
        result: { text: "Numer 123" },
        confirmedBy: ANNA,
        confirmedAt: T0,
      },
    });
    expect(
      (await decide(ref, "a", "needs_check", outcome("succeeded"), KASIA))
        .status,
    ).toBe("stale");
    await expectConsistent(ref);

    // A finished item no longer blocks a new action with the same element.
    await finish(ref, "b", outcome("succeeded"));
    await finish(ref, "c", outcome("succeeded"));
    expect((await expectConsistent(ref)).state).toBe("succeeded");
    await startAction(["a"], { type: ref.type });
  });

  it("stops only items that never started, and uncertain ones go on with their locks (spec §10)", async () => {
    const ref = await startAction(["fresh", "retry", "unknown", "manual"]);
    await finish(ref, "retry", outcome("retrying"));
    await finish(ref, "unknown", { ...outcome("retrying"), verifyFirst: true });
    await finish(ref, "manual", outcome("data_error"));
    await retryItems(ref, {
      keys: ["manual"],
      from: ["data_error"],
      by: ANNA,
      now: T0,
    });
    await stopActionItems(ref, KASIA, T0);

    // item → its state after "Zatrzymaj"
    const cases: Record<string, ItemState> = {
      fresh: "skipped", // waiting, never started
      retry: "skipped", // retrying, surely not done
      unknown: "retrying", // retrying after an unknown outcome: verified first
      manual: "waiting", // retried by a person: verified first
    };
    const items = await readItems(ref.id);
    expect(
      Object.fromEntries(items.map((item) => [item.key, item.state])),
    ).toEqual(cases);
    for (const item of items)
      if (item.state !== "skipped") expect(item.verifyFirst).toBe(true);
    // Locks: checked by expectConsistent for every item that is not skipped.
    expect(await expectConsistent(ref)).toMatchObject({
      state: "running",
      stopped: { by: KASIA },
    });
  });

  it("adds items to a new, running and finished action without touching what a person or a worker holds", async () => {
    const { ref, record } = newAction(["ok", "bad", "active"]);
    const add = (keys: string[], now = T0) =>
      addItemsToAction({
        ...record,
        action: { ...record.action, title: "Later title", author: KASIA },
        items: keys.map((key) => ({ key, name: `Zdjęcie ${key}` })),
        settings: { tags: ["later"] },
        by: KASIA,
        now,
      });

    // No action yet: created as by `createActionRecord`.
    expect(await addItemsToAction({ ...record, by: ANNA })).toMatchObject({
      status: "ok",
      started: ["ok", "bad", "active"],
      summary: { state: "running", total: 3, startedAt: T0 },
    });
    await finish(ref, "ok", outcome("succeeded"));
    await finish(ref, "bad", outcome("data_error"));
    const claim = { now: T0, deadline: T0 + 300_000, claimId: "worker" };
    await claimItem(ref, "active", claim);

    // Running: a new item goes to the end, finished ones start again, the one of a worker stays with it.
    expect(await add(["new", "active", "bad", "ok"], T0 + 1)).toMatchObject({
      status: "ok",
      started: ["new", "bad", "ok"],
      summary: { title: "Test", author: ANNA, total: 4 },
    });
    const items = await readItems(ref.id);
    expect(items.map(({ key, index }) => [key, index])).toEqual([
      ["ok", 0],
      ["bad", 1],
      ["active", 2],
      ["new", 3],
    ]);
    expect(items[1]).toMatchObject({
      state: "waiting",
      attempts: 0,
      verifyFirst: true,
      retriedBy: KASIA,
    });
    expect(items[1]?.reason).toBeUndefined();
    expect(items[2]).toMatchObject({ state: "running", claimId: "worker" });
    expect(items[3]?.verifyFirst).toBeUndefined();
    expect(await readSettings(ref.id)).toEqual({ tags: [] });
    await expectConsistent(ref);

    // Finished and resolved, with an item to check, one that Anna settles right now and a skipped one.
    await saveItemResult(ref, "active", outcome("needs_check"), claim, T0);
    await finish(ref, "ok", outcome("warning"));
    await finish(ref, "bad", outcome("data_error"));
    await stopActionItems(ref, ANNA, T0); // skips "new"
    await claimDecision(ref, "ok", "warning", {
      now: T0,
      deadline: T0 + 300_000,
      claimId: "anna",
      by: ANNA,
    });
    await markActionResolved(ref.id, ANNA, T0);
    const before = [await readSummary(ref.id), await readItems(ref.id)];
    expect(await add(["active", "ok", "new"])).toMatchObject({
      status: "ok",
      started: [],
    });
    expect([await readSummary(ref.id), await readItems(ref.id)]).toEqual(
      before,
    );

    const reopened = await add(["active", "ok", "new", "bad", "last"]);
    expect(reopened).toMatchObject({ status: "ok", started: ["bad", "last"] });
    const summary = await expectConsistent(ref);
    expect(summary.state).toBe("running");
    for (const mark of ["resolved", "stopped", "finishedAt"])
      expect(summary).not.toHaveProperty(mark);
  });

  it("starts each item once when two calls add partly the same items, also as the last item ends", async () => {
    // Each round is one race; either order of the calls must end in the same state.
    for (let round = 0; round < 15; round++) {
      const { ref, record } = newAction(["a", "b", "c"]);
      const add = (keys: string[]) =>
        addItemsToAction({
          ...record,
          items: keys.map((key) => ({ key, name: key })),
          by: ANNA,
        });
      const startedBy = async (...calls: ReturnType<typeof add>[]) =>
        (await Promise.all(calls)).flatMap((result) =>
          result.status === "ok" ? result.started : [result.status],
        );

      // Both calls find no action: one creates it, the other one adds to it.
      const created = await startedBy(add(["a", "b"]), add(["b", "c"]));
      expect(created.sort()).toEqual(["a", "b", "c"]);
      expect((await expectConsistent(ref)).total).toBe(3);

      // The last item ends while its action gets a new item and two calls restart a finished one.
      await finish(ref, "a", outcome("data_error"));
      await finish(ref, "b", outcome("succeeded"));
      const claim = { now: T0, deadline: T0 + 300_000, claimId: "last" };
      await claimItem(ref, "c", claim);
      const [started, saved] = await Promise.all([
        startedBy(add(["a", "d"]), add(["a", "e"])),
        saveItemResult(ref, "c", outcome("succeeded"), claim, T0),
      ]);
      expect(started.sort()).toEqual(["a", "d", "e"]);
      expect(saved.status).toBe("saved");
      const summary = await expectConsistent(ref);
      expect(summary).toMatchObject({
        state: "running",
        total: 5,
        counts: { waiting: 3, succeeded: 2 },
      });
      expect((await readItems(ref.id)).map((item) => item.index)).toEqual([
        0, 1, 2, 3, 4,
      ]);
    }
  });

  it("refuses to add an item of another action and then changes nothing", async () => {
    const holder = await startAction(["taken"]);
    const { ref, record } = newAction(["free", "taken"], { type: holder.type });
    const conflict = {
      status: "conflict",
      key: "taken",
      name: "Zamówienie taken",
      actionId: holder.id,
    };
    expect(await addItemsToAction({ ...record, by: ANNA })).toEqual(conflict);
    expect(await readSummary(ref.id)).toBeNull();

    const own = { ...record, items: record.items.slice(0, 1) };
    await addItemsToAction({ ...own, by: ANNA });
    await finish(ref, "free", outcome("data_error"));
    const before = [await readSummary(ref.id), await readItems(ref.id)];
    expect(await addItemsToAction({ ...record, by: ANNA })).toEqual(conflict);
    expect([await readSummary(ref.id), await readItems(ref.id)]).toEqual(
      before,
    );
    expect(await readLocks(ref.type)).toEqual({ taken: holder.id });
  });

  it("treats a lock of an action that no longer exists as free", async () => {
    const earlier = await startAction(["y"]);
    await finish(earlier, "y", outcome("data_error"));
    const gone = await startAction(["x", "y"], { type: earlier.type });
    const retryY = () =>
      retryItems(earlier, {
        keys: ["y"],
        from: ["data_error"],
        by: ANNA,
        now: T0,
      });
    expect(await retryY()).toMatchObject({ status: "conflict", key: "y" });

    // The action is gone, its locks are left.
    await testRedis().hdel(ACTIONS_KEY, gone.id);
    expect(await retryY()).toMatchObject({ status: "ok", retried: ["y"] });
    const { record } = newAction(["x"], { type: earlier.type });
    expect((await createActionRecord(record)).status).toBe("created");
  });

  it("keeps counters equal to the items when many workers save at once", async () => {
    const keys = Array.from({ length: 30 }, (_, i) => `o${i}`);
    const ref = await startAction(keys);
    const states: ItemOutcome["state"][] = [
      "succeeded",
      "data_error",
      "retrying",
      "transient_error",
      "needs_check",
      "warning",
    ];
    // "Zatrzymaj" meets the workers halfway, so some claims fail: that is expected here.
    await Promise.all([
      ...keys.map(async (key, i) => {
        const claimId = randomUUID();
        const claim = await claimItem(ref, key, {
          now: T0,
          deadline: T0 + 300_000,
          claimId,
        });
        if (claim.status !== "claimed") return;
        await saveItemResult(
          ref,
          key,
          outcome(states[i % states.length] ?? "succeeded"),
          { claimId },
          T0,
        );
      }),
      stopActionItems(ref, ANNA, T0),
    ]);
    await expectConsistent(ref);
  });

  it("removes succeeded, stopped and resolved actions 7 days after their end and never failed or running ones (K10)", async () => {
    const now = T0 + 30 * DAY;
    const old = now - RETENTION_MS - 1;
    const fresh = now - RETENTION_MS + 1;
    // name → how the action ends and when; true: it is removed
    const cases: Record<
      string,
      { end: () => Promise<ActionRef>; purged: boolean }
    > = {
      "succeeded 7 days ago": {
        end: () => ended("succeeded", old),
        purged: true,
      },
      "succeeded 6 days ago": {
        end: () => ended("succeeded", fresh),
        purged: false,
      },
      "stopped 7 days ago": { end: () => ended("skipped", old), purged: true },
      "failed 30 days ago": {
        end: () => ended("data_error", T0),
        purged: false,
      },
      "running for 30 days": {
        end: () => ended("retrying", T0),
        purged: false,
      },
      "resolved 7 days ago, an item still to check": {
        end: () => ended("needs_check", T0, (ref) => resolve(ref, old)),
        purged: true,
      },
      "failed long ago, resolved 6 days ago": {
        end: () => ended("data_error", T0, (ref) => resolve(ref, fresh)),
        purged: false,
      },
      "failed 8 days ago, warning settled today": {
        end: () =>
          ended("warning", now - 8 * DAY, (ref) =>
            decide(ref, "x", "warning", { state: "succeeded" }, ANNA, now),
          ),
        purged: false,
      },
    };
    const resolve = (ref: ActionRef, at: number) =>
      markActionResolved(ref.id, ANNA, at);
    async function ended(
      state: ItemState,
      at: number,
      then?: (ref: ActionRef) => Promise<unknown>,
    ) {
      const ref = await startAction(["x"], { now: at });
      if (state === "skipped") await stopActionItems(ref, ANNA, at);
      else await finish(ref, "x", outcome(state as ItemOutcome["state"]), at);
      await then?.(ref);
      return ref;
    }
    const refs = new Map<string, ActionRef>();
    for (const [name, row] of Object.entries(cases))
      refs.set(name, await row.end());

    const purged = new Set(await purgeOldActions(now));
    const survivors = new Set(
      (await readSummaries()).map((summary) => summary.id),
    );
    const result = Object.fromEntries(
      [...refs].map(([name, ref]) => [
        name,
        purged.has(ref.id) && !survivors.has(ref.id),
      ]),
    );
    expect(result).toEqual(
      Object.fromEntries(
        Object.entries(cases).map(([name, row]) => [name, row.purged]),
      ),
    );
    for (const [name, ref] of refs)
      if (cases[name]?.purged) {
        expect(await readItems(ref.id)).toEqual([]);
        expect(Object.values(await readLocks(ref.type))).not.toContain(ref.id);
      }
  });

  it("keeps one entry per failing automatic task and removes it after a success", async () => {
    const failure = {
      title: "Synchronizacja ofert z Allegro",
      reason: "Allegro nie odpowiedziało",
      runId: "job-1",
      attempts: 1,
    };
    await recordTaskFailure("allegro-offers", failure, T0);
    await recordTaskFailure("allegro-offers", failure, T0 + 1); // the same run delivered again
    await recordTaskFailure(
      "allegro-offers",
      { ...failure, runId: "job-2" },
      T0 + DAY,
    );
    const summary = await readSummary(taskActionId("allegro-offers"));
    expect(summary).toMatchObject({
      state: "failed",
      repeats: 2,
      author: { name: "System" },
      finishedAt: T0 + DAY,
    });
    expect(summary?.counts.transient_error).toBe(1);
    await clearTask("allegro-offers");
    expect(await readSummaries()).toEqual([]);
  });
});
