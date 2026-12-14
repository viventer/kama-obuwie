import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as offersWorker } from "@/app/api/sync/allegro-offers/worker/route";
import { POST as gmcWorker } from "@/app/api/sync/gmc/availability/worker/route";
import { ACTIONS_KEY, readSummaries } from "@/server/background-actions/store";
import {
  ALLEGRO_SYNC_KEY,
  GMC_SYNC_KEY,
  resetSyncJobState,
} from "@/server/jobs/syncJobState";
import { signedQstashRequest } from "../../support/qstash";
import { flushRedis, testRedis } from "../../support/redis";
import { callRouteWithRequest, type RouteHandler } from "../../support/route";

// The real Allegro listing swallows its own errors and Google never fails a whole batch in a test, so the syncs
// themselves are replaced: what is checked is what the routes do with their outcome.
const sync = vi.hoisted(() => ({ offers: vi.fn(), gmc: vi.fn() }));
vi.mock("@/modules/offers/server/service", () => ({
  syncAllegroOffers: sync.offers,
  syncGmcBatch: sync.gmc,
}));

const ALL_DONE = { hasMore: false, nextBatch: null, AL1: { success: true } };

beforeEach(async () => {
  await flushRedis();
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  sync.offers.mockReset();
  sync.gmc.mockReset();
});

/** A new run of a sync: what the queue route saves before the worker starts. */
const startRun = (stateKey: string, jobId: string) =>
  resetSyncJobState(stateKey, { status: "queued", jobId });

const callOffersWorker = (batch = 0) =>
  callRouteWithRequest(
    offersWorker as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/sync/allegro-offers/worker",
      {
        batch,
        channel: "AL1",
      },
    ),
  );
const callGmcWorker = (batch = 0) =>
  callRouteWithRequest(
    gmcWorker as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/sync/gmc/availability/worker",
      { batch },
    ),
  );

const entries = async () =>
  (await readSummaries()).map(({ id, state, repeats, title }) => ({
    id,
    state,
    repeats,
    title,
  }));

describe("automatic task reports", () => {
  it("a failed offer sync is one entry, its repeats grow once per run and a good run removes it", async () => {
    sync.offers.mockRejectedValue(new Error("Allegro nie odpowiedziało"));

    await startRun(ALLEGRO_SYNC_KEY, "job-1");
    expect((await callOffersWorker()).status).toBe(500);
    // QStash delivers the message of the same run again.
    expect((await callOffersWorker()).status).toBe(500);
    expect(await entries()).toEqual([
      {
        id: "system:allegro-offers",
        state: "failed",
        repeats: 1,
        title: "Synchronizacja ofert z Allegro",
      },
    ]);

    await startRun(ALLEGRO_SYNC_KEY, "job-2");
    await callOffersWorker();
    expect((await entries())[0]?.repeats).toBe(2);

    // A run that ends well after a retry of its message clears the entry.
    sync.offers.mockResolvedValue(ALL_DONE);
    await startRun(ALLEGRO_SYNC_KEY, "job-3");
    expect((await callOffersWorker()).status).toBe(200);
    expect(await entries()).toEqual([]);
  });

  it("GMC reports a thrown error and an unsuccessful end, and a good run removes the entry", async () => {
    sync.gmc.mockRejectedValue(new Error("Google nie odpowiedziało"));
    await startRun(GMC_SYNC_KEY, "job-1");
    expect((await callGmcWorker()).status).toBe(500);
    expect(await entries()).toMatchObject([
      { id: "system:gmc-availability", state: "failed", repeats: 1 },
    ]);

    sync.gmc.mockResolvedValue({ success: false, hasMore: false });
    await startRun(GMC_SYNC_KEY, "job-2");
    await callGmcWorker();
    expect(await entries()).toMatchObject([{ repeats: 2 }]);

    sync.gmc.mockResolvedValue({ success: true, hasMore: false });
    await startRun(GMC_SYNC_KEY, "job-3");
    expect((await callGmcWorker()).status).toBe(200);
    expect(await entries()).toEqual([]);
  });

  it("a failure of the report does not change the result of the sync", async () => {
    // The list of actions cannot be written: a hash command on a string key fails.
    await testRedis().set(ACTIONS_KEY, "not a hash");

    sync.gmc.mockResolvedValue({ success: true, hasMore: false });
    await startRun(GMC_SYNC_KEY, "job-1");
    const good = await callGmcWorker();
    expect(good.status).toBe(200);
    expect(await good.json()).toMatchObject({ success: true });

    sync.gmc.mockRejectedValue(new Error("Google nie odpowiedziało"));
    await startRun(GMC_SYNC_KEY, "job-2");
    const bad = await callGmcWorker();
    expect(bad.status).toBe(500);
    expect(await bad.json()).toMatchObject({
      success: false,
      error: "Google nie odpowiedziało",
    });
  });
});
