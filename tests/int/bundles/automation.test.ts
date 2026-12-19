import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as nightRoute } from "@/app/api/jobs/bundles/route";
import {
  handleJob,
  retryItems,
} from "@/modules/background-actions/server/service";
import { isAutomationAction, type Proposal } from "@/modules/bundles/schemas";
import {
  getBundleAutomationView,
  getBundlesView,
} from "@/modules/bundles/server/queries";
import {
  cancelAutomationRun,
  confirmAutomationRun,
  setBundleAutomation,
  startAutomationRun,
  startCheck,
  startPublish,
  updateProposal,
} from "@/modules/bundles/server/service";
import type { Season } from "@/modules/catalog/schemas";
import type { Actor } from "@/server/auth/permissions";
import { readItems, readSummaries } from "@/server/background-actions/store";
import { seedModel, sell } from "../../drivers/bundles";
import {
  addBundle,
  type BundleFault,
  type BundleRequest,
} from "../../drivers/fakeBundles";
import { fake } from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { isolateTests } from "../../support/intTests";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis, testRedis } from "../../support/redis";
import { callRouteWithRequest } from "../../support/route";

const anna: Actor = { kind: "user", userId: "anna", role: "VERIFIED" };
const HOUR = 3_600_000;
const seasons: Season[] = ["wiosna", "lato", "jesień", "zima"];
const SHOES = { name: "półbuty", allegroId: "100", seasons };

isolateTests();
beforeEach(async () => {
  await flushRedis();
  await connectFakeAllegro();
  fake.mode.qstash = "ok";
  for (const method of ["error", "log"] as const)
    vi.spyOn(console, method).mockImplementation(() => {});
  // Three older models in other categories: they go to the bundles, and the automation publishes none of their own.
  await seedModel("T1", { name: "trzewiki", allegroId: "200", seasons }, 60);
  await seedModel("S1", { name: "sneakersy", allegroId: "300", seasons }, 60);
  await seedModel("K1", { name: "kapcie", allegroId: "400", seasons }, 60);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const seedNew = (code: string, daysOld = 1) => seedModel(code, SHOES, daysOld);
const insoles = () => sell("8000001", "Wkładki żelowe", "900");

/** One delivery of a signed message. Without `messageId` a new night. */
async function deliver({
  messageId = `night-${randomUUID()}`,
  retried = 0,
  body = {},
}: {
  messageId?: string;
  retried?: number;
  body?: { runId?: string };
} = {}): Promise<number> {
  const res = await callRouteWithRequest(
    nightRoute,
    signedQstashRequest(
      "http://localhost:3000/api/jobs/bundles",
      body,
      undefined,
      { messageId, retried },
    ),
  );
  return res.status;
}

/** "Uruchom teraz" and the delivery of its message. */
async function runNow(): Promise<string> {
  const { runId } = await startAutomationRun(anna);
  expect(fake.qstashMessages.at(-1)).toEqual({ runId });
  expect((await view()).state).toEqual({ status: "checking" });
  expect(await deliver({ body: { runId } })).toBe(200);
  return runId;
}

/** The actions of the automation, the newest first. */
const runs = async () =>
  (await readSummaries()).filter(({ id }) => isAutomationAction(id));

/** Carries out every part of an action. `times`: QStash may deliver a message more than once. */
async function publish(actionId: string, times = 1): Promise<void> {
  for (const { key } of await readItems(actionId))
    for (let i = 0; i < times; i++)
      await handleJob({ kind: "item", actionId, type: "bundle-publish", key });
}

async function night(): Promise<string> {
  const before = (await runs()).length;
  expect(await deliver()).toBe(200);
  const all = await runs();
  expect(all).toHaveLength(before + 1);
  await publish(all[0].id);
  return all[0].id;
}

/** "Przygotuj propozycje", carried out. */
async function prepareList(): Promise<string> {
  const id = randomUUID();
  await startCheck(anna, { id, season: "zima", discardedEdits: [] });
  await handleJob({
    kind: "item",
    actionId: id,
    type: "bundle-check",
    key: "check",
  });
  return id;
}

const onList = async (code: string): Promise<Proposal> => {
  const { proposals } = await getBundlesView(anna);
  const found = proposals.find(({ model }) => model.name === `Norden ${code}`);
  if (!found) throw new Error(`No proposal ${code}`);
  return found;
};

async function correct(code: string): Promise<void> {
  const { key, version, slots } = await onList(code);
  await updateProposal(anna, {
    checkId: (await getBundlesView(anna)).check?.id ?? "",
    key,
    version,
    slots: slots
      .slice(0, 2)
      .map(({ modelKeys }) => ({ modelKeys: [...modelKeys] })),
  });
}

const view = () => getBundleAutomationView(anna);
const lastRun = async () => (await view()).settings?.lastRun;
const report = async () => (await readItems("system:bundles"))[0];

const isBundles = ({ url }: { url: string }) =>
  url.startsWith("/sale/flexible-bundles");
const writes = () =>
  fake.requests
    .filter((request) => isBundles(request) && request.method !== "GET")
    .map(({ method }) => method);
/** A refused POST is repeated until Allegro frees the offers of a deleted bundle, so only deletes are counted. */
const deletes = () => writes().filter((method) => method === "DELETE");
/** Reads of the whole list of bundles: only a check does them. */
const checks = () =>
  fake.requests.filter(
    ({ method, url }) =>
      method === "GET" &&
      url.startsWith("/sale/flexible-bundles?") &&
      !url.includes("offer.id"),
  ).length;
/** The entry offers of our bundles. */
const ours = () =>
  [...fake.bundles.all.values()]
    .filter(({ createdBy }) => createdBy === "USER")
    .map(({ slots }) => slots[0].offers.map(({ id }) => id));

/** Does something once, while the first check reads the bundles. */
function duringRead(act: () => Promise<unknown>): void {
  let done = false;
  fake.bundles.fault = async ({ method }) => {
    if (done || method !== "GET") return undefined;
    done = true;
    await act();
    return undefined;
  };
}
const refusePost = ({ method }: BundleRequest): BundleFault | undefined =>
  method === "POST"
    ? {
        carriedOut: false,
        reply: { status: 422, code: "X", userMessage: "Nie" },
      }
    : undefined;

it("does nothing at night when switched off, and when on publishes the new model without the corrected and the partly covered one", async () => {
  const fresh = await seedNew("N1");
  await seedNew("N2");
  const covered = await seedNew("N3");
  addBundle(fake.bundles, "USER", [covered.slice(0, 2), [insoles()]]);
  await prepareList();
  await correct("N2");

  fake.requests.length = 0;
  expect(await deliver()).toBe(200);
  expect(fake.requests).toEqual([]);
  expect(await runs()).toEqual([]);
  expect((await view()).settings).toEqual({ enabled: false, lastRun: null });

  // Switching on publishes nothing by itself.
  await setBundleAutomation(anna, { enabled: true });
  expect(fake.requests).toEqual([]);
  await night();
  expect(ours()).toEqual([covered.slice(0, 2), fresh]);
  expect(await lastRun()).toMatchObject({
    trigger: "night",
    status: "done",
    created: 1,
    removed: 0,
    unpublishedModels: 0,
    skipped: { edited: 1, partial: 1, categories: 0, active: 0 },
    skippedModels: expect.arrayContaining([
      { key: expect.any(String), name: "Norden N2", reason: "edited" },
      { key: expect.any(String), name: "Norden N3", reason: "partial" },
    ]),
  });
  // The published one leaves the list of the panel, the correction stays.
  await expect(onList("N1")).rejects.toThrow();
  expect(await onList("N2")).toMatchObject({ edited: true, version: 2 });

  // A read that is not whole publishes nothing and is never shown as a night without work.
  await seedNew("N4");
  fake.promotions.offersTotalExtra = 1;
  expect(await deliver()).toBe(500);
  expect(await runs()).toHaveLength(1);
  expect(await lastRun()).toMatchObject({
    status: "failed",
    created: null,
    error: "Nie udało się pobrać wszystkich zestawów z Allegro.",
  });
  expect((await report()).reason).toBe((await lastRun())?.error);
});

it("makes one bundle and the same numbers from a message that comes again at any moment", async () => {
  const fresh = await seedNew("N1");
  addBundle(fake.bundles, "ALLEGRO", [fresh, [insoles()]]);
  await setBundleAutomation(anna, { enabled: true });
  const messageId = "night-1";

  // A manual check works. It is reported only when QStash gives up.
  const check = randomUUID();
  await startCheck(anna, { id: check, season: "zima", discardedEdits: [] });
  expect(await deliver({ messageId: "busy", retried: 2 })).toBe(500);
  expect(await report()).toBeUndefined();
  expect(await deliver({ messageId: "busy", retried: 3 })).toBe(500);
  expect((await report()).reason).toContain("trwała inna praca");
  expect(await lastRun()).toMatchObject({
    status: "failed",
    error: expect.stringContaining("trwała inna praca"),
  });
  expect(checks()).toBe(0);
  await flushRedis();

  // The delivery stops after the snapshot is saved, because a manual check has started.
  duringRead(() =>
    testRedis().hset("bg:locks:bundle-check", { check: "manual" }),
  );
  expect(await deliver({ messageId })).toBe(500);
  expect(await runs()).toEqual([]);
  await testRedis().del("bg:locks:bundle-check");
  // QStash takes no message about the parts: with no page open at night nothing would publish them.
  fake.mode.qstash = "down";
  expect(await deliver({ messageId, retried: 1 })).toBe(500);
  expect(await runs()).toHaveLength(1);
  expect(await lastRun()).toMatchObject({ status: "running" });
  fake.mode.qstash = "ok";
  expect(checks()).toBe(1);

  const [{ id }] = await runs();
  expect(await deliver({ messageId, retried: 2 })).toBe(200);
  expect(fake.qstashBatched.map(({ body }) => body)).toContainEqual({
    kind: "watchdog",
    actionId: id,
    type: "bundle-publish",
  });
  await expect(setBundleAutomation(anna, { enabled: false })).rejects.toThrow(
    "Trwa przebieg",
  );
  await publish(id, 2);
  const result = await lastRun();
  expect(result).toMatchObject({ status: "done", created: 1, removed: 1 });
  expect(await deliver({ messageId, retried: 3 })).toBe(200);

  expect(checks()).toBe(1);
  expect(await runs()).toHaveLength(1);
  expect(deletes()).toHaveLength(1);
  expect(ours()).toEqual([fresh]);
  expect(await lastRun()).toEqual(result);
  expect((await view()).state).toEqual({ status: "idle" });
});

it("writes nothing to Allegro before „Uruchom teraz” is confirmed and refuses a preview that is not current", async () => {
  const fresh = await seedNew("N1");
  addBundle(fake.bundles, "ALLEGRO", [fresh, [insoles()]]);

  const cancelled = await runNow();
  expect((await view()).state).toEqual({
    status: "ready",
    preview: {
      runId: cancelled,
      bundles: 1,
      models: 1,
      removals: 1,
      otherModels: [],
      skipped: 0,
    },
  });
  await cancelAutomationRun(anna, { runId: cancelled });
  expect(await view()).toMatchObject({
    state: { status: "idle" },
    settings: { lastRun: null },
  });
  const refused = (runId: string) =>
    expect(confirmAutomationRun(anna, { runId })).rejects.toThrow(
      "Ten podgląd jest już nieaktualny",
    );
  await refused(cancelled);
  // Its message comes again.
  expect(await deliver({ body: { runId: cancelled } })).toBe(200);
  expect((await view()).state).toEqual({ status: "idle" });

  const yesterday = await runNow();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 23.9 * HOUR });
  expect((await view()).state).toEqual({ status: "expired" });
  await refused(yesterday);
  vi.useRealTimers();

  // Any publishing of bundles makes it old.
  const older = await runNow();
  const checkId = await prepareList();
  const { key, version } = await onList("T1");
  await startPublish(anna, {
    id: randomUUID(),
    checkId,
    proposals: [{ key, version }],
  });
  expect((await view()).state).toEqual({ status: "manual", work: "publish" });
  await refused(older);
  expect(writes()).toEqual([]);
  expect(await runs()).toEqual([]);
  const [manual] = await readSummaries().then((all) =>
    all.filter(({ type }) => type === "bundle-publish"),
  );
  await publish(manual.id);
  fake.requests.length = 0;

  // Two clicks at once are one action, of the person who confirmed it.
  const runId = await runNow();
  await refused(older);
  const clicks = await Promise.allSettled([
    confirmAutomationRun(anna, { runId }),
    confirmAutomationRun(anna, { runId }),
  ]);
  expect(clicks.map(({ status }) => status)).toContain("fulfilled");
  await confirmAutomationRun(anna, { runId });
  await expect(cancelAutomationRun(anna, { runId })).rejects.toThrow(
    "Publikacja już ruszyła",
  );
  const [action, ...others] = await runs();
  expect(others).toEqual([]);
  expect(action).toMatchObject({ total: 1, author: { id: "anna" } });
  expect(await view()).toMatchObject({
    state: { status: "publishing", finished: 0, total: 1 },
    settings: { lastRun: { runId, trigger: "panel", status: "running" } },
  });
  await publish(action.id);
  expect(deletes()).toHaveLength(1);
  expect(await lastRun()).toMatchObject({
    runId,
    status: "done",
    created: 1,
    removed: 1,
  });
});

it("repeats a failed check of „Uruchom teraz” once before it says that it failed", async () => {
  await seedNew("N1");
  fake.promotions.offersTotalExtra = 1;
  const { runId } = await startAutomationRun(anna);
  expect(await deliver({ body: { runId } })).toBe(500);
  expect(await view()).toMatchObject({
    state: { status: "checking" },
    settings: { lastRun: null },
  });
  expect(await report()).toBeUndefined();
  expect(await deliver({ body: { runId }, retried: 1 })).toBe(500);
  expect(await view()).toMatchObject({
    state: { status: "idle" },
    settings: { lastRun: { runId, trigger: "panel", status: "failed" } },
  });
  expect((await report()).reason).toContain("Nie udało się pobrać");
});

it("leaves out only the model corrected between the check and the publishing", async () => {
  const codes = ["N1", "N2", "N3"];
  const offers = [];
  for (const code of codes) offers.push(await seedNew(code));
  await prepareList();

  // After the preview.
  const runId = await runNow();
  await correct("N2");
  await confirmAutomationRun(anna, { runId });
  const [panel] = await runs();
  expect((await readItems(panel.id)).map(({ name }) => name).sort()).toEqual([
    "Norden N1",
    "Norden N3",
  ]);
  fake.bundles.fault = refusePost;
  await publish(panel.id);
  expect(await lastRun()).toMatchObject({
    status: "partial",
    created: 0,
    unpublishedModels: 2,
    skipped: { edited: 1 },
  });

  // At night, while Allegro is being read.
  await setBundleAutomation(anna, { enabled: true });
  duringRead(() => correct("N3"));
  await night();
  expect(ours()).toEqual([offers[0]]);
  expect(await lastRun()).toMatchObject({
    status: "done",
    created: 1,
    skipped: { edited: 2 },
  });
});

it("closes only the failure whose offers display our bundle", async () => {
  const fixed = await seedNew("N1");
  // Today is its last day.
  const broken = await seedNew("N2", 30);
  await setBundleAutomation(anna, { enabled: true });
  fake.bundles.fault = refusePost;
  const first = await night();
  const issues = async () =>
    ((await view()).issues ?? [])
      .map(({ name, kind, next, runId }) => [name, kind, next, runId])
      .sort();
  const runOf = (actionId: string) => actionId.slice("auto-".length);
  expect(await issues()).toEqual([
    ["Norden N1", "failed", "night", runOf(first)],
    ["Norden N2", "failed", "too_old", runOf(first)],
  ]);
  expect(await lastRun()).toMatchObject({
    status: "partial",
    created: 0,
    unpublishedModels: 2,
  });

  // Somebody made a bundle for the first model. The second one fails again, and is there once.
  addBundle(fake.bundles, "USER", [fixed, [insoles()]]);
  const second = await night();
  expect(await issues()).toEqual([
    ["Norden N2", "failed", "too_old", runOf(second)],
  ]);
  expect((await readItems(first)).map(({ state }) => state)).toEqual([
    "succeeded",
    "succeeded",
  ]);

  // Our bundle in some of the offers is no proof, and neither is the success of another model.
  addBundle(fake.bundles, "USER", [broken.slice(1), ["8000001"]]);
  await seedNew("N3");
  fake.bundles.fault = () => undefined;
  await night();
  expect(ours()).toHaveLength(3);
  expect(await issues()).toHaveLength(1);
  // Nor are ended offers.
  fake.promotions.offers = fake.promotions.offers.filter(
    ({ id }) => !broken.includes(String(id)),
  );
  await prepareList();
  expect(await issues()).toHaveLength(1);

  // No answer to the creation in any attempt: nobody says that there is no bundle.
  await seedNew("N4");
  fake.bundles.fault = ({ method }) =>
    method === "POST" ? { carriedOut: false, reply: "lost" } : undefined;
  expect(await deliver()).toBe(200);
  const [{ id }] = await runs();
  for (let attempt = 1; attempt <= 3; attempt++) {
    await publish(id);
    const [{ nextAttemptAt }] = await readItems(id);
    if (nextAttemptAt)
      vi.useFakeTimers({ toFake: ["Date"], now: nextAttemptAt });
  }
  expect(await issues()).toContainEqual([
    "Norden N4",
    "unconfirmed",
    "night",
    runOf(id),
  ]);
});

it("keeps saying that a model lost its bundle, and leaves a corrected one to people also after „Ponów”", async () => {
  const fresh = await seedNew("N1");
  addBundle(fake.bundles, "ALLEGRO", [fresh, [insoles()]]);
  await setBundleAutomation(anna, { enabled: true });
  fake.bundles.fault = refusePost;
  await night();
  const last = await night();
  // The second night had nothing to delete: its "nothing changed" does not hide the first one.
  const issues = (await view()).issues ?? [];
  expect(issues).toHaveLength(1);
  expect(issues[0].reasons).toEqual([
    expect.stringContaining("Niczego nie zmieniliśmy"),
    expect.stringContaining("nie ma teraz żadnego zestawu"),
  ]);

  await prepareList();
  await correct("N1");
  fake.bundles.fault = () => undefined;
  fake.requests.length = 0;
  const [{ key }] = await readItems(last);
  await retryItems(anna, { actionId: last, keys: [key] });
  await publish(last);
  expect(writes()).toEqual([]);
  expect((await readItems(last))[0]).toMatchObject({
    state: "data_error",
    reason: expect.stringContaining("Ktoś poprawił propozycję"),
  });
});

it("never deletes a bundle of the seller, or anything that the check did not show", async () => {
  const fresh = await seedNew("N1");
  const other = await seedNew("N2");
  const automatic = addBundle(fake.bundles, "ALLEGRO", [fresh, [insoles()]]);
  await setBundleAutomation(anna, { enabled: true });
  expect(await deliver()).toBe(200);
  // After the check: the seller saved the automatic bundle as their own, and Allegro made a new one.
  automatic.createdBy = "USER";
  addBundle(fake.bundles, "ALLEGRO", [other, ["8000001"]]);
  const [run] = await runs();
  await publish(run.id);
  expect(writes()).toEqual([]);
  expect((await readItems(run.id)).map(({ reason }) => reason).sort()).toEqual([
    expect.stringContaining("nie było podczas sprawdzenia"),
    expect.stringContaining("już Wasz zestaw"),
  ]);

  // A day later the same data publish nothing, whoever asks.
  automatic.createdBy = "ALLEGRO";
  expect(await deliver()).toBe(200);
  const [late] = await runs();
  const count = fake.bundles.all.size;
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 25 * HOUR });
  await publish(late.id);
  expect(writes()).toEqual([]);
  expect(fake.bundles.all.size).toBe(count);
  for (const { state, reason } of await readItems(late.id)) {
    expect(state).toBe("data_error");
    expect(reason).toContain("minęły 24 godziny");
  }
});
