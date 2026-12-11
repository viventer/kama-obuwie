import { describe, expect, it } from "vitest";
import type { ActionResult } from "@/server/action";
import { AppError } from "@/server/errors";
import { loginAs } from "../../drivers/auth";
import { signedQstashRequest } from "../../support/qstash";
import {
  callRoute,
  callRouteWithRequest,
  type RouteHandler,
} from "../../support/route";
import { withRequest } from "../../support/shims/next/request-context";
import {
  discoverActions,
  discoverRoutes,
  inlineUseServerHits,
  type RouteRef,
} from "./discover";
import { type Access, policy } from "./policy";

const CALL_MS = 10_000;
const CONCURRENCY = 8;
const TEST_MS = 90_000;

const actions = await discoverActions();
const routes = await discoverRoutes();
const accessOf = (id: string): Access | undefined => policy[id]?.access;
const isPanel = (id: string): boolean => accessOf(id) === "PANEL";

const panelRoutes = routes.filter((route) => isPanel(route.id));
const sessionRoutes = routes.filter(
  (route) => accessOf(route.id) === "SESSION",
);
const qstashRoutes = routes.filter((route) => accessOf(route.id) === "QSTASH");
const guardedActions = actions.filter((action) => isPanel(action.id));
const recordedGaps = guardedActions.filter((action) => policy[action.id]?.bug);
const protectedActions = guardedActions.filter(
  (action) => !policy[action.id]?.bug,
);

/** Runs `run` for every item (a few at a time). A thrown error or a timeout becomes the outcome, never a pass. */
async function outcomes<T extends { id: string }>(
  items: T[],
  run: (item: T) => Promise<string>,
): Promise<Map<string, string>> {
  const results = new Map<string, string>();
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve("timeout"), CALL_MS);
      });
      results.set(
        item.id,
        await Promise.race([
          run(item).catch((error: unknown) => `threw ${String(error)}`),
          timeout,
        ]),
      );
      clearTimeout(timer);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

/** The ids whose outcome is not the expected one, with what happened instead. */
function mismatches(
  results: Map<string, string>,
  expected: string[],
): string[] {
  return [...results]
    .filter(([, outcome]) => !expected.includes(outcome))
    .map(
      ([id, outcome]) => `${id}: got ${outcome}, want ${expected.join(" or ")}`,
    )
    .sort();
}

const QUERY: Record<string, string> = {
  "GET /api/auth/allegro/callback": "?code=x&state=missing-session&account=AL1",
};
const pathOf = (route: RouteRef): string =>
  (route.id.split(" ")[1] ?? "").replace(/\[[^\]]+\]/g, "test-id");

async function statusOf(
  route: RouteRef,
  cookies?: Record<string, string>,
): Promise<string> {
  const pattern = route.id.split(" ")[1] ?? "";
  const params = Object.fromEntries(
    [...pattern.matchAll(/\[([^\]]+)\]/g)].map(([, name]) => [name, "test-id"]),
  );
  const result = await callRoute(route.handler as RouteHandler, {
    method: route.method,
    path: pathOf(route) + (QUERY[route.id] ?? ""),
    params,
    cookies,
  });
  return String(result.status);
}

/** Actions built with `createAction` return the refusal, the older ones throw it. */
function refusalCode(result: unknown): string | undefined {
  if (!result || typeof result !== "object" || !("ok" in result)) return;
  const action = result as ActionResult<unknown>;
  return action.ok ? undefined : action.error.code;
}

async function actionOutcome(
  action: (typeof actions)[number],
  cookies: Record<string, string> = {},
): Promise<string> {
  try {
    const result = await withRequest({ cookies }, () => action.fn());
    return refusalCode(result) ?? "returned";
  } catch (error) {
    return error instanceof AppError ? error.code : `threw ${String(error)}`;
  }
}

let anonymousActions: Promise<Map<string, string>> | undefined;
const anonymousOutcomes = () =>
  (anonymousActions ??= outcomes(guardedActions, (action) =>
    actionOutcome(action),
  ));

describe("auth matrix", () => {
  it("policy.ts lists exactly the server actions and routes that exist", () => {
    const live = new Set([...actions, ...routes].map((item) => item.id));
    const missing = [...live]
      .filter((id) => !policy[id])
      .map((id) => `no policy: ${id}`);
    const dead = Object.keys(policy)
      .filter((id) => !live.has(id))
      .map((id) => `dead policy: ${id}`);
    expect([...missing, ...dead].sort()).toEqual([]);
  });

  it("no server action module has a use server directive in the middle of the file", () => {
    expect(inlineUseServerHits()).toEqual([]);
  });

  it(
    "guarded routes answer 401 without a session",
    async () => {
      const results = await outcomes(
        [...panelRoutes, ...sessionRoutes],
        (route) => statusOf(route),
      );
      expect(mismatches(results, ["401"])).toEqual([]);
    },
    TEST_MS,
  );

  it(
    "UNVERIFIED gets 403 on every guarded route and action",
    async () => {
      const unverified = (await loginAs("UNVERIFIED")).cookies;
      expect([
        ...mismatches(
          await outcomes(panelRoutes, (route) => statusOf(route, unverified)),
          ["403"],
        ),
        ...mismatches(
          await outcomes(protectedActions, (action) =>
            actionOutcome(action, unverified),
          ),
          ["FORBIDDEN"],
        ),
      ]).toEqual([]);
    },
    TEST_MS,
  );

  it(
    "guarded server actions refuse with UNAUTHORIZED without a session",
    async () => {
      const results = new Map(
        [...(await anonymousOutcomes())].filter(([id]) =>
          protectedActions.some((action) => action.id === id),
        ),
      );
      expect(mismatches(results, ["UNAUTHORIZED"])).toEqual([]);
    },
    TEST_MS,
  );

  it(
    "the unprotected server actions are exactly the recorded ones (B15)",
    async () => {
      const unprotected = [...(await anonymousOutcomes())]
        .filter(([, outcome]) => outcome !== "UNAUTHORIZED")
        .map(([id]) => id);
      const recorded = recordedGaps.map((action) => action.id);
      expect({
        newGaps: unprotected.filter((id) => !recorded.includes(id)).sort(),
        fixedGaps: recorded.filter((id) => !unprotected.includes(id)).sort(),
      }).toEqual({ newGaps: [], fixedGaps: [] });
    },
    TEST_MS,
  );

  it("a signed QStash request passes the checks inside the job without a session", async () => {
    const worker = routes.find(
      (route) => route.id === "POST /api/sync/gmc/availability/worker",
    );
    if (!worker) throw new Error("GMC worker route not found");
    const result = await callRouteWithRequest(
      worker.handler as RouteHandler,
      signedQstashRequest(`http://localhost:3000${pathOf(worker)}`, {
        batch: 0,
      }),
    );
    expect(result.status).toBe(200);
  });

  // A missing signature gets 403 from the library. A wrong one makes it throw SignatureError (Next would answer 500)
  // before the handler runs; that is a rejection too. Any other thrown error is still a mismatch.
  it(
    "QStash routes reject a missing or a wrong signature",
    async () => {
      const attempts = qstashRoutes.flatMap((route) => [
        {
          id: `${route.id} without signature`,
          send: () =>
            callRoute(route.handler as RouteHandler, {
              method: "POST",
              path: pathOf(route),
            }),
        },
        {
          id: `${route.id} with a wrong signature`,
          send: () =>
            callRouteWithRequest(
              route.handler as RouteHandler,
              signedQstashRequest(
                `http://localhost:3000${pathOf(route)}`,
                {},
                "sig_wrong",
              ),
            ),
        },
      ]);
      const results = await outcomes(attempts, async (attempt) => {
        try {
          return String((await attempt.send()).status);
        } catch (error) {
          return error instanceof Error && error.name === "SignatureError"
            ? "SignatureError"
            : `threw ${String(error)}`;
        }
      });
      expect(mismatches(results, ["401", "403", "SignatureError"])).toEqual([]);
    },
    TEST_MS,
  );
});
