import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateAllegroTokenCacheInternal } from "@/integrations/allegro/tokenCache";
import {
  handleJob,
  resolveWarning,
  retryItems,
} from "@/modules/background-actions/server/service";
import { promotionViews } from "@/modules/promotions/fixtures";
import {
  ALREADY_HIGHLIGHTED_RESULT,
  HIGHLIGHT_COST_GROSZE,
  type PromotionHighlight,
} from "@/modules/promotions/schemas";
import {
  disableRenewal,
  enableHighlights,
  highlightOperation,
} from "@/modules/promotions/server/service";
import { saveSnapshot } from "@/modules/promotions/server/snapshot";
import type { Actor } from "@/server/auth/permissions";
import { RetryableError } from "@/server/background-actions/errors";
import { startBackgroundAction } from "@/server/background-actions/service";
import { claimItem, readItems } from "@/server/background-actions/store";
import type {
  ActionItem,
  OperationContext,
} from "@/server/background-actions/types";
import { adminDB } from "@/server/firebase";
import {
  fake,
  type PromoFault,
  type PromoRequest,
} from "../../drivers/fakeServices";
import { connectFakeAllegro } from "../../drivers/orders";
import { flushRedis } from "../../support/redis";

vi.mock("node:timers/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:timers/promises")>()),
  setTimeout: vi.fn(async () => undefined),
}));

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The running highlights of other people end and renew then. */
const RENEWS_AT = new Date(Date.now() + 5 * DAY).toISOString();
const TYPE = highlightOperation.type;
const REMOVE = "REMOVE_WITH_END_OF_CYCLE";
const LOST_AFTER: PromoFault = { carriedOut: true, reply: "lost" };
const LOST_BEFORE: PromoFault = { carriedOut: false, reply: "lost" };

let anna: Actor;
let kasia: Actor;

beforeEach(async () => {
  await flushRedis();
  invalidateAllegroTokenCacheInternal();
  await connectFakeAllegro();
  anna = await user("Anna");
  kasia = await user("Kasia");
});

afterEach(() => {
  vi.useRealTimers();
});

async function user(firstName: string): Promise<Actor> {
  const userId = `user-${randomUUID()}`;
  await adminDB.collection("users").doc(userId).set({ firstName });
  return { kind: "user", userId, role: "VERIFIED" };
}

let lastId = 9_000_000_000;

/** An offer on Allegro. `packageId`: a highlight that somebody else switched on, with a renewal. */
function allegroOffer(packageId?: string, active = true): string {
  const id = String(++lastId);
  fake.promo.offers.set(id, {
    active,
    base: packageId
      ? {
          id: packageId,
          validFrom: new Date(Date.now() - 5 * DAY).toISOString(),
          validTo: null,
          nextCycleDate: RENEWS_AT,
        }
      : null,
  });
  return id;
}

/** The action as `enableHighlights` starts it, without the checks before it. */
async function start(...offerIds: string[]): Promise<string> {
  const id = randomUUID();
  await startBackgroundAction(anna, highlightOperation, {
    id,
    title: "Włączanie wyróżnień",
    items: offerIds.map((key) => ({ key, name: `Oferta ${key}` })),
    settings: {
      offers: Object.fromEntries(
        offerIds.map((key) => [key, { colourId: "colour-1", size: "38" }]),
      ),
    },
  });
  return id;
}

/** QStash is a closed port in int tests, so the tests deliver the messages. */
const deliver = (actionId: string, key: string) =>
  handleJob({ kind: "item", actionId, type: TYPE, key });

const moveClock = (ms: number) => {
  const now = Date.now() + ms;
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
};

async function item(actionId: string, key: string): Promise<ActionItem> {
  const found = (await readItems(actionId)).find((i) => i.key === key);
  if (!found) throw new Error(`no item ${key}`);
  return found;
}

async function history(
  actionId: string,
  offerId: string,
): Promise<PromotionHighlight | undefined> {
  const doc = await adminDB
    .collection("promotionHighlights")
    .doc(`${actionId}_${offerId}`)
    .get();
  return doc.data() as PromotionHighlight | undefined;
}

const sent = (type: PromoRequest, offerId: string): number =>
  fake.requests.filter(
    ({ url, body }) =>
      url.includes(`/${offerId}/`) && JSON.stringify(body).includes(type),
  ).length;

const charges = (offerId: string): number =>
  fake.promo.charges.filter((id) => id === offerId).length;

const renews = (offerId: string): boolean =>
  Boolean(fake.promo.offers.get(offerId)?.base?.nextCycleDate);

/** Breaks the given requests in order; the ones after them work. */
function breakRequests(faults: [PromoRequest, PromoFault][]) {
  const left = [...faults];
  return (request: PromoRequest): PromoFault | undefined => {
    const index = left.findIndex(([type]) => type === request);
    return index < 0 ? undefined : left.splice(index, 1)[0][1];
  };
}

describe("switching a highlight on", () => {
  it("waits 90 seconds and reads the active package before and after removing renewal", async () => {
    const key = allegroOffer();
    const id = await start(key);
    const events: string[] = [];
    vi.mocked(delay).mockImplementationOnce(async (ms) => {
      events.push(String(ms));
    });
    fake.promo.fault = (request) => {
      events.push(request);
      return request === REMOVE ? LOST_AFTER : undefined;
    };
    await deliver(id, key);
    expect(events).toEqual(["GET", "CHANGE", "90000", "GET", REMOVE, "GET"]);
    expect((await item(id, key)).state).toBe("succeeded");
  });

  it.each(["pending", "missing", "disappeared", "unreadable"])(
    "never reports success or pays again for a %s package",
    async (state) => {
      const key = allegroOffer();
      const id = await start(key);
      let reads = 0;
      fake.promo.fault = (request) => {
        if (request !== "GET") return;
        reads++;
        if (reads !== (state === "disappeared" ? 3 : 2)) return;
        if (state === "unreadable") return LOST_BEFORE;
        const offer = fake.promo.offers.get(key);
        if (!offer?.base) throw new Error("Missing test package");
        if (state === "pending") offer.pending = offer.base;
        offer.base = null;
      };
      await deliver(id, key);
      moveClock(5 * MINUTE);
      await deliver(id, key);
      expect((await item(id, key)).state).toBe("data_error");
      expect(await history(id, key)).toMatchObject({
        state: "intent",
        costGrosze: null,
        expiryConfirmed: false,
      });
      expect(sent("CHANGE", key)).toBe(1);
      expect(sent(REMOVE, key)).toBe(state === "disappeared" ? 1 : 0);
    },
  );

  it("does not clear a renewal warning when the package has disappeared", async () => {
    const key = allegroOffer();
    const id = await start(key);
    fake.promo.fault = (request) =>
      request === REMOVE ? { carriedOut: false, reply: "ok" } : undefined;
    await deliver(id, key);
    expect(sent(REMOVE, key)).toBe(1);
    expect((await item(id, key)).state).toBe("warning");
    fake.promo.offers.set(key, { active: true, base: null });
    await expect(
      resolveWarning(kasia, { actionId: id, key }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await item(id, key)).state).toBe("warning");
    expect((await history(id, key))?.expiryConfirmed).toBe(false);
    expect(sent(REMOVE, key)).toBe(1);
  });

  it("never pays twice and never leaves a silent renewal, whatever Allegro answers", async () => {
    type Case = {
      name: string;
      faults: [PromoRequest, PromoFault][];
      states: ActionItem["state"][];
      charged: 0 | 1;
      saved: PromotionHighlight["state"];
    };
    const refuse = (status: number): PromoFault => ({
      carriedOut: false,
      reply: status,
    });
    const cases: Case[] = [
      {
        name: "everything works",
        faults: [],
        states: ["succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "lost answer, bought",
        faults: [["CHANGE", LOST_AFTER]],
        states: ["succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "5xx, bought",
        faults: [["CHANGE", { carriedOut: true, reply: 503 }]],
        states: ["succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "lost answer, not bought: repeated only after the check",
        faults: [["CHANGE", LOST_BEFORE]],
        states: ["retrying", "succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "lost answer, never bought: the last request may still arrive",
        faults: [
          ["CHANGE", LOST_BEFORE],
          ["CHANGE", LOST_BEFORE],
          ["CHANGE", LOST_BEFORE],
        ],
        states: ["retrying", "retrying", "needs_check"],
        charged: 0,
        saved: "intent",
      },
      {
        name: "a refusal of the data is final",
        faults: [["CHANGE", refuse(422)]],
        states: ["data_error"],
        charged: 0,
        saved: "off",
      },
      {
        name: "429 surely bought nothing",
        faults: [["CHANGE", refuse(429)]],
        states: ["retrying", "succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "the renewal goes off at the fifth try",
        faults: [1, 2, 3, 4].map(() => [REMOVE, LOST_BEFORE]),
        states: ["succeeded"],
        charged: 1,
        saved: "on",
      },
      {
        name: "the renewal stays on",
        faults: [1, 2, 3, 4, 5].map(() => [REMOVE, refuse(500)]),
        states: ["warning"],
        charged: 1,
        saved: "on",
      },
    ];
    const run = cases.map((expected) => ({
      ...expected,
      key: allegroOffer(),
      fault: breakRequests(expected.faults),
    }));
    fake.promo.fault = (request, id) =>
      run.find(({ key }) => key === id)?.fault(request);
    const id = await start(...run.map(({ key }) => key));

    for (let attempt = 0; attempt < 3; attempt++) {
      const due = run.filter(({ states }) => states[attempt]);
      await Promise.all(due.map(({ key }) => deliver(id, key)));
      for (const { name, key, states } of due)
        expect((await item(id, key)).state, name).toBe(states[attempt]);
      moveClock(5 * MINUTE);
    }
    // A message delivered once more changes nothing.
    await Promise.all(run.map(({ key }) => deliver(id, key)));

    for (const { name, key, charged, saved, states } of run) {
      expect(charges(key), name).toBe(charged);
      const document = await history(id, key);
      expect(document?.state, name).toBe(saved);
      if (charged === 0) continue;
      const warned = states.at(-1) === "warning";
      expect(renews(key), name).toBe(warned);
      expect(document, name).toMatchObject({
        offerId: key,
        colourId: "colour-1",
        size: "38",
        startsAt: expect.any(String),
        endsAt: expect.any(String),
        expiryConfirmed: !warned,
        expiryConfirmedAt: warned ? null : expect.any(String),
        costGrosze: HIGHLIGHT_COST_GROSZE,
        actionId: id,
      });
    }

    // The button of the warning ends the renewal and buys nothing.
    const unconfirmed = run.find(({ states }) => states[0] === "warning")!.key;
    expect((await item(id, unconfirmed)).warning?.text).toMatch(
      /^Włączone, ale odnowi się płatnie \d\d\.\d\d\.\d{4}$/,
    );
    await resolveWarning(kasia, { actionId: id, key: unconfirmed });
    expect((await item(id, unconfirmed)).state).toBe("succeeded");
    expect(renews(unconfirmed)).toBe(false);
    expect(await history(id, unconfirmed)).toMatchObject({
      expiryConfirmed: true,
      expiryConfirmedAt: expect.any(String),
    });
    expect(sent("CHANGE", unconfirmed)).toBe(1);
  }, 60_000);

  it("waits for a person when Allegro cannot be read, and their retry finishes the bought highlight", async () => {
    const key = allegroOffer();
    const id = await start(key);
    let down = false;
    fake.promo.fault = (request) => {
      if (request === "CHANGE") down = true;
      return down ? LOST_AFTER : undefined;
    };
    await deliver(id, key);
    moveClock(MINUTE);
    await deliver(id, key);
    expect(await item(id, key)).toMatchObject({
      state: "needs_check",
      check: { serviceHref: `${fake.url}/oferta/${key}` },
    });

    // "Nie wykonało się, ponów" although it did, first with Allegro still down.
    for (const state of ["retrying", "succeeded"]) {
      if (state === "succeeded") fake.promo.fault = () => undefined;
      else await retryItems(kasia, { actionId: id, keys: [key] });
      await deliver(id, key);
      expect((await item(id, key)).state).toBe(state);
      moveClock(MINUTE);
    }
    expect(sent("CHANGE", key)).toBe(1);
    expect(charges(key)).toBe(1);
    expect(renews(key)).toBe(false);
    expect(await history(id, key)).toMatchObject({
      state: "on",
      expiryConfirmed: true,
      decidedBy: { name: "Kasia" },
    });
  });

  it("settles an intent older than the highlight only by a person's decision, never one just sent", async () => {
    const cases = [
      { ageMs: 11 * DAY, decided: false, status: "unknown" },
      { ageMs: 11 * DAY, decided: true, status: "not_done" },
      { ageMs: 20_000, decided: true, status: "unknown" },
      { ageMs: MINUTE, decided: false, status: "unknown" },
    ];
    for (const { ageMs, decided, status } of cases) {
      const key = allegroOffer();
      const id = await start(key);
      await saveHistory(id, key, {
        state: "intent",
        intentAt: new Date(Date.now() - ageMs).toISOString(),
      });
      const { item: claimed, context } = await claim(id, key);
      const decidedBy = decided ? { id: "k", name: "Kasia" } : undefined;
      expect(
        await highlightOperation.verify(claimed, { ...context, decidedBy }),
      ).toEqual({ status });
    }

    // The whole way: no answer, 11 days in "needs check", then the decision while the first look at Allegro fails.
    const key = allegroOffer();
    const id = await start(key);
    fake.promo.fault = breakRequests([
      ["CHANGE", LOST_BEFORE],
      // The read before the paid request works.
      ["GET", { carriedOut: true, reply: "ok" }],
      ["GET", LOST_BEFORE],
      ["GET", LOST_BEFORE],
      ["GET", LOST_BEFORE],
    ]);
    await deliver(id, key);
    moveClock(MINUTE);
    await deliver(id, key);
    expect((await item(id, key)).state).toBe("needs_check");
    moveClock(11 * DAY);
    invalidateAllegroTokenCacheInternal();
    await connectFakeAllegro();
    await retryItems(kasia, { actionId: id, keys: [key] });
    // The confirmation is dated after the answer of Allegro, however long it took.
    let answeredAt = 0;
    const broken = fake.promo.fault;
    fake.promo.fault = (request, offerId) => {
      if (request === REMOVE) {
        moveClock(5_000);
        answeredAt = Date.now();
      }
      return broken(request, offerId);
    };
    await deliver(id, key);
    expect((await item(id, key)).state).toBe("succeeded");
    expect(charges(key)).toBe(1);
    expect(renews(key)).toBe(false);
    const document = await history(id, key);
    expect(document?.decidedBy?.name).toBe("Kasia");
    expect(
      Date.parse(document?.expiryConfirmedAt ?? ""),
    ).toBeGreaterThanOrEqual(answeredAt);
  });

  it("pays once when the worker stops at any step and wakes up after another one took over", async () => {
    const steps: { at: PromoRequest; fault: PromoFault }[] = [
      { at: "GET", fault: { carriedOut: true, reply: "ok" } },
      { at: "CHANGE", fault: LOST_BEFORE },
      { at: "CHANGE", fault: { carriedOut: true, reply: "ok" } },
      { at: REMOVE, fault: LOST_BEFORE },
      { at: REMOVE, fault: { carriedOut: true, reply: "ok" } },
    ];
    for (const { at, fault } of steps) {
      const name = `${at}, ${fault.carriedOut ? "after" : "before"}`;
      vi.useRealTimers();
      const key = allegroOffer();
      const id = await start(key);
      let wake = () => {};
      const asleep = new Promise<void>((resolve) => {
        wake = resolve;
      });
      let stopped = false;
      fake.promo.fault = (request) => {
        if (stopped || request !== at) return undefined;
        stopped = true;
        return { ...fault, after: asleep };
      };

      const first = deliver(id, key);
      await vi.waitFor(() => expect(stopped, name).toBe(true));
      moveClock(6 * MINUTE);
      await deliver(id, key);
      expect((await item(id, key)).state, name).toBe("succeeded");
      wake();
      await first;

      expect((await item(id, key)).state, name).toBe("succeeded");
      expect(charges(key), name).toBe(1);
      expect(renews(key), name).toBe(false);
      expect(await history(id, key), name).toMatchObject({
        state: "on",
        expiryConfirmed: true,
      });
    }

    // The last step: everything is done and saved, only the engine does not know it.
    vi.useRealTimers();
    const key = allegroOffer();
    const id = await start(key);
    const { item: claimed, context } = await claim(id, key);
    await highlightOperation.perform(claimed, context);
    moveClock(6 * MINUTE);
    await deliver(id, key);
    expect((await item(id, key)).state).toBe("succeeded");
    expect(sent("CHANGE", key)).toBe(1);
  }, 60_000);

  it("does not send the paid request when it could leave late", async () => {
    const aborted = AbortSignal.abort();
    const cases: {
      name: string;
      tokenLeftS?: number;
      deadlineInMs?: number;
      signal?: AbortSignal;
    }[] = [
      { name: "the token would be refreshed first", tokenLeftS: 80 },
      { name: "no time for the renewal", deadlineInMs: 3 * MINUTE },
      { name: "the attempt was given up", signal: aborted },
    ];
    for (const { name, tokenLeftS, deadlineInMs, signal } of cases) {
      invalidateAllegroTokenCacheInternal();
      await flushRedis();
      await connectFakeAllegro();
      if (tokenLeftS)
        await adminDB
          .collection("allegroAuthData")
          .doc("tokens")
          .update({
            "AL1.expiresAt": Math.floor(Date.now() / 1000) + tokenLeftS,
          });
      const key = allegroOffer();
      const { item: claimed, context } = await claim(await start(key), key);
      const error = await highlightOperation
        .perform(
          {
            ...claimed,
            deadline: deadlineInMs
              ? Date.now() + deadlineInMs
              : claimed.deadline,
          },
          { ...context, signal: signal ?? context.signal },
        )
        .then(
          () => null,
          (e: unknown) => e,
        );
      // After an abort the engine does not listen any more, so the kind of the error does not matter.
      if (!signal) expect(error, name).toBeInstanceOf(RetryableError);
      expect(error, name).not.toBeNull();
      expect(sent("CHANGE", key), name).toBe(0);
    }
  });

  it("sends nothing for an offer that is already highlighted or not active", async () => {
    const same = allegroOffer("emphasized10d");
    const other = allegroOffer("emphasized1d");
    const inactive = allegroOffer(undefined, false);
    const id = await start(same, other, inactive);
    for (const key of [same, other, inactive]) await deliver(id, key);

    for (const key of [same, other])
      expect(await item(id, key)).toMatchObject({
        state: "succeeded",
        result: { text: ALREADY_HIGHLIGHTED_RESULT },
      });
    expect((await item(id, inactive)).state).toBe("data_error");
    for (const key of [same, other, inactive]) {
      expect(sent("modificationType" as PromoRequest, key)).toBe(0);
      expect(await history(id, key)).toBeUndefined();
    }
  });
});

describe("starting the action", () => {
  /** The data of the page with one colour whose sizes are these offers. */
  async function showOnPage(...offerIds: string[]) {
    const [colour] = promotionViews.list.colours;
    const [size] = colour.sizes;
    const sizes = offerIds.map((offerId, i) => ({
      ...size,
      offerId,
      size: String(36 + i),
    }));
    await saveSnapshot(
      {
        fetchedAt: new Date(),
        colours: [{ ...colour, sizes }],
        renewals: [],
        billingAccess: true,
        activeOffers: sizes.length,
        unlinkedOffers: 0,
      },
      async () => true,
    );
  }

  it("checks every offer at Allegro again and starts nothing when one has changed", async () => {
    const free = allegroOffer();
    const cases = [
      { changed: allegroOffer("emphasized1d"), message: /Już wyróżnione: / },
      { changed: allegroOffer(undefined, false), message: /Nieaktywne na / },
      { changed: "123", message: /nie ma już w danych/ },
    ];
    await showOnPage(free, cases[0].changed, cases[1].changed);
    for (const { changed, message } of cases) {
      const id = randomUUID();
      await expect(
        enableHighlights(anna, { id, offerIds: [free, changed] }),
      ).rejects.toMatchObject({
        code: "CONFLICT",
        message: expect.stringMatching(message),
      });
      expect(await readItems(id)).toEqual([]);
    }
  });

  it("starts one action for a double click and for two people, and pays once", async () => {
    const key = allegroOffer();
    await showOnPage(key);
    const id = randomUUID();
    const input = { id, offerIds: [key] };
    const clicks = await Promise.all([
      enableHighlights(anna, input),
      enableHighlights(anna, input),
    ]);
    expect(clicks.map((summary) => summary.id)).toEqual([id, id]);
    const other = { id: randomUUID(), offerIds: [key] };
    await expect(enableHighlights(kasia, other)).rejects.toMatchObject({
      code: "CONFLICT",
    });

    await Promise.all([deliver(id, key), deliver(id, key)]);
    // Sent again after the end: the same action, not "already highlighted". The other person still gets a refusal.
    expect(await enableHighlights(anna, input)).toMatchObject({
      id,
      state: "succeeded",
    });
    await expect(enableHighlights(kasia, other)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(charges(key)).toBe(1);
  });
});

describe("switching only the renewal off", () => {
  it("ends the renewal of a highlight of the panel, refuses others and never buys", async () => {
    const left = allegroOffer("emphasized10d");
    await saveHistory("old", left, { state: "intent" });
    const foreign = allegroOffer("emphasized10d");
    await saveHistory("old", foreign, { state: "off" });
    const running = allegroOffer("emphasized10d");
    await saveHistory("old", running, { state: "intent" });
    await start(running);

    for (let click = 0; click < 2; click++)
      await disableRenewal(anna, { offerId: left });
    for (const offerId of [foreign, running]) {
      await expect(disableRenewal(anna, { offerId })).rejects.toMatchObject({
        code: "CONFLICT",
      });
      expect(renews(offerId)).toBe(true);
    }

    expect(renews(left)).toBe(false);
    expect(await history("old", left)).toMatchObject({
      state: "on",
      expiryConfirmed: true,
      endsAt: RENEWS_AT,
    });
    expect(fake.promo.charges).toEqual([]);
  });

  it("closes an old intent when nothing of ours runs, without inventing a highlight", async () => {
    const intentAt = new Date(Date.now() - 11 * DAY).toISOString();
    const cases = [
      { offerId: allegroOffer(), newer: false },
      { offerId: allegroOffer("emphasized1d"), newer: false },
      // A later highlight of the same offer hides the old intent, and its own renewal still goes off.
      { offerId: allegroOffer("emphasized10d"), newer: true },
    ];
    for (const { offerId, newer } of cases) {
      await saveHistory("old", offerId, { state: "intent", intentAt });
      if (newer) await saveHistory("new", offerId, { state: "on" });
      await disableRenewal(anna, { offerId });
      const closed = await history("old", offerId);
      expect(closed).toMatchObject({ state: "off", expiryConfirmed: false });
      expect(closed).not.toHaveProperty("endsAt");
      expect(closed).not.toHaveProperty("costGrosze");
      if (newer) expect(renews(offerId)).toBe(false);
    }
  });
});

/** A document of the panel, sent 10 minutes ago unless `data` says otherwise. */
const saveHistory = (
  actionId: string,
  offerId: string,
  data: Partial<PromotionHighlight>,
) =>
  adminDB
    .collection("promotionHighlights")
    .doc(`${actionId}_${offerId}`)
    .set({
      offerId,
      source: "panel",
      actionId,
      intentAt: new Date(Date.now() - 10 * MINUTE).toISOString(),
      expiryConfirmed: false,
      ...data,
    });

/** Takes the item like a worker does, for a direct call of the operation. */
async function claim(actionId: string, key: string) {
  const now = Date.now();
  const claimed = await claimItem({ id: actionId, type: TYPE }, key, {
    now,
    deadline: now + 5 * MINUTE,
    claimId: randomUUID(),
  });
  if (claimed.status !== "claimed") throw new Error(claimed.status);
  const context: OperationContext<{
    offers: Record<string, { colourId: string; size: string }>;
  }> = {
    actionId,
    author: claimed.summary.author,
    settings: highlightOperation.settings.parse(claimed.settings),
    signal: new AbortController().signal,
    attempt: 1,
  };
  return { item: claimed.item, context };
}
