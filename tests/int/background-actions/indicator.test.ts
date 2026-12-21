import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/background-actions/route";
import type { PanelResponse } from "@/modules/background-actions/hooks/useBackgroundActions";
import { testOperation } from "@/modules/background-actions/server/test-operation";
import { indicatorScenes } from "@/modules/customer-service/fixtures";
import { getIndicator } from "@/modules/customer-service/server/queries";
import { startBackgroundAction } from "@/server/background-actions/service";
import type { BackgroundActionsResponse } from "@/server/background-actions/types";
import { flushRedis } from "../../support/redis";
import { callRoute } from "../../support/route";
import { createSession, type TestSession } from "../../support/session";

// The one mock of this file: a read of the tile cannot be made to fail on demand any other way.
vi.mock("@/modules/customer-service/server/queries", () => ({
  getIndicator: vi.fn(),
}));

let session: TestSession;

beforeEach(async () => {
  await flushRedis();
  session = await createSession("VERIFIED");
  await startBackgroundAction(
    { kind: "user", userId: session.uid, role: "VERIFIED" },
    testOperation,
    {
      id: randomUUID(),
      title: "Akcja testowa",
      items: [{ key: "a", name: "Element a" }],
      settings: { label: "Test", slowMs: 0 },
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function poll() {
  const result = await callRoute(GET, {
    path: "/api/background-actions",
    cookies: session.cookies,
  });
  return { status: result.status, body: await result.json<PanelResponse>() };
}

describe("GET /api/background-actions with the tile of customer service", () => {
  it("carries the tile in the same answer", async () => {
    vi.mocked(getIndicator).mockResolvedValue(indicatorScenes.urgentClaim);

    const { status, body } = await poll();

    expect(status).toBe(200);
    expect(body.customerService).toEqual(indicatorScenes.urgentClaim);
    expect(body.actions).toHaveLength(1);
  });

  it("still answers with the actions when the tile cannot be read", async () => {
    vi.mocked(getIndicator).mockRejectedValue(new Error("Redis is gone"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const { status, body } = await poll();

    expect(status).toBe(200);
    expect(body.customerService).toBeNull();
    expect((body as BackgroundActionsResponse).actions).toHaveLength(1);
    // The failure is logged by its operation name, not shown to the user.
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining("customerService.indicator"),
      expect.anything(),
    );
  });
});
