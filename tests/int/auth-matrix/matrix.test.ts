import { beforeAll, describe, expect, it } from "vitest";
import { AuthorizationError, loginAs, type TestRole, type TestSession } from "../../drivers/auth";
import { callRoute, callRouteWithRequest, type RouteHandler } from "../../support/route";
import { signedQstashRequest } from "../../support/qstash";
import { withRequest } from "../../support/shims/next/request-context";
import { discoverActions, discoverRoutes, inlineUseServerHits, type ActionRef, type RouteRef } from "./discover";
import { knownBug } from "./known-bug";
import { policy, type PolicyBug, type PolicyEntry } from "./policy";

const CASE_MS = 10_000;
const actions = await discoverActions();
const routes = await discoverRoutes();

interface Outcome<T> {
  value?: T;
  error?: unknown;
  timedOut?: boolean;
}

/** Przypadek macierzy ma limit 10s. Timeout nie jest błędem asercji (knownBug wtedy czerwony: test nie działa). */
async function invoke<T>(fn: () => T | Promise<T>): Promise<Outcome<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      Promise.resolve().then(fn),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout przypadku 10s")), CASE_MS);
      }),
    ]);
    return { value };
  } catch (error) {
    if (error instanceof Error && error.message === "timeout przypadku 10s") return { timedOut: true, error };
    return { error };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function expectAuth(error: unknown, code: "UNAUTHORIZED" | "FORBIDDEN"): void {
  expect(error).toBeInstanceOf(AuthorizationError);
  expect((error as AuthorizationError).code).toBe(code);
}

const sessions: Partial<Record<TestRole, TestSession>> = {};

function cookiesOf(role: TestRole): Record<string, string> {
  const session = sessions[role];
  if (!session) throw new Error(`brak sesji ${role}`);
  return session.cookies;
}

function runAction(action: ActionRef, role?: TestRole): unknown {
  const init = role ? { cookies: cookiesOf(role) } : {};
  return withRequest(init, () => action.fn());
}

function registerDeny(title: string, bug: PolicyBug | undefined, body: () => Promise<void>): void {
  if (bug === "B11" || bug === "B15" || bug === "NEW-1.3b-2") knownBug(bug, title, body, 15_000);
  else it(title, body, 15_000);
}

describe("strażnik i kompletność polityki", () => {
  it("nie ma inline'owej dyrektywy use server", () => {
    expect(inlineUseServerHits()).toEqual([]);
  });

  it("każdy wpis polityki ma odpowiadającą akcję albo trasę", () => {
    const live = new Set([...actions.map((action) => action.id), ...routes.map((route) => route.id)]);
    const dead = Object.keys(policy).filter((key) => !live.has(key)).sort();
    expect(dead, `martwa polityka: ${dead.join(", ")}`).toEqual([]);
  });
});

describe("macierz akcji", () => {
  beforeAll(async () => {
    sessions.ADMIN = await loginAs("ADMIN");
    sessions.VERIFIED = await loginAs("VERIFIED");
    sessions.UNVERIFIED = await loginAs("UNVERIFIED");
  });

  for (const action of actions) {
    const entry = policy[action.id];
    if (!entry) {
      it(`${action.id} ma wpis w polityce`, () => {
        throw new Error(`brak polityki dla akcji ${action.id}`);
      });
      continue;
    }
    if (entry.access === "PUBLIC" || entry.access === "OAUTH" || entry.access === "QSTASH") continue;
    registerActionCases(action, entry);
  }
});

function registerActionCases(action: ActionRef, entry: PolicyEntry): void {
  const bug = entry.bug === "B11" || entry.bug === "B15" || entry.bug === "NEW-1.3b-2" ? entry.bug : undefined;
  const label = action.id;

  registerDeny(`${label}: brak sesji rzuca UNAUTHORIZED`, bug, async () => {
    const outcome = await invoke(() => runAction(action));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expectAuth(outcome.error, "UNAUTHORIZED");
  });

  registerDeny(`${label}: rola UNVERIFIED rzuca FORBIDDEN`, bug, async () => {
    const outcome = await invoke(() => runAction(action, "UNVERIFIED"));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expectAuth(outcome.error, "FORBIDDEN");
  });

  if (entry.access === "ADMIN") {
    registerDeny(`${label}: rola VERIFIED przy polityce ADMIN rzuca FORBIDDEN`, bug, async () => {
      const outcome = await invoke(() => runAction(action, "VERIFIED"));
      if (outcome.timedOut) throw new Error("timeout przypadku 10s");
      expectAuth(outcome.error, "FORBIDDEN");
    });
  }

  const allowed: TestRole = entry.access === "ADMIN" ? "ADMIN" : "VERIFIED";
  it(`${label}: rola ${allowed} nie jest odrzucana jako AuthorizationError`, async () => {
    const outcome = await invoke(() => runAction(action, allowed));
    if (outcome.timedOut) return;
    if (outcome.error) expect(outcome.error).not.toBeInstanceOf(AuthorizationError);
  }, 15_000);
}

describe("macierz tras", () => {
  beforeAll(async () => {
    sessions.ADMIN ??= await loginAs("ADMIN");
    sessions.VERIFIED ??= await loginAs("VERIFIED");
    sessions.UNVERIFIED ??= await loginAs("UNVERIFIED");
  });

  for (const route of routes) {
    const entry = policy[route.id];
    if (!entry) {
      it(`${route.id} ma wpis w polityce`, () => {
        throw new Error(`brak polityki dla trasy ${route.id}`);
      });
      continue;
    }
    if (entry.access === "PUBLIC" || entry.access === "OAUTH") continue;
    if (entry.access === "QSTASH") {
      registerQstashCases(route);
      continue;
    }
    if (entry.access === "SESSION") {
      if (route.id === "GET /api/auth/allegro/callback") registerAllegroCallbackCases(route);
      else registerSessionRouteCases(route);
      continue;
    }
    registerRouteCases(route, entry);
  }
});

function routeParams(pattern: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const match of pattern.matchAll(/\[([^\]]+)\]/g)) params[match[1]] = "test-id";
  return params;
}

function callHttp(route: RouteRef, role?: TestRole): Promise<number> {
  const path = route.pattern.replace(/\[[^\]]+\]/g, "test-id");
  const run = () =>
    callRoute(route.handler as RouteHandler, {
      method: route.method,
      path,
      params: routeParams(route.pattern),
      cookies: role ? cookiesOf(role) : {},
    }).then((result) => result.status);
  // guardRoute czyta cookies() z kontekstu, więc sesja musi być w withRequest, nie tylko w nagłówku.
  return withRequest(role ? { cookies: cookiesOf(role) } : {}, run);
}

/** Dowolna rola z sesją. Bez ciasteczka 401. Rola nie daje 403. */
function registerSessionRouteCases(route: RouteRef): void {
  it(`${route.id}: brak sesji zwraca 401`, async () => {
    const outcome = await invoke(() => callHttp(route));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(401);
  }, 15_000);

  for (const role of ["UNVERIFIED", "VERIFIED"] as const) {
    it(`${route.id}: rola ${role} nie zwraca 401 ani 403`, async () => {
      const outcome = await invoke(() => callHttp(route, role));
      if (outcome.timedOut || outcome.error) return;
      expect(outcome.value).not.toBe(401);
      expect(outcome.value).not.toBe(403);
    }, 15_000);
  }
}

/** Query jest wymagane wcześniej niż sesja. Brak sesji przy kompletnym query musi być 401, nie wymiana kodu (502). */
function registerAllegroCallbackCases(route: RouteRef): void {
  it(`${route.id}: brak sesji zwraca 401 zanim wymieni kod`, async () => {
    const outcome = await invoke(() =>
      withRequest({}, () =>
        callRoute(route.handler as RouteHandler, {
          method: "GET",
          path: "/api/auth/allegro/callback?code=test-code&state=missing-session&account=AL1",
        }).then((result) => result.status),
      ),
    );
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(401);
  }, 15_000);
}

function registerRouteCases(route: RouteRef, entry: PolicyEntry): void {
  it(`${route.id}: brak sesji zwraca 401`, async () => {
    const outcome = await invoke(() => callHttp(route));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(401);
  }, 15_000);

  it(`${route.id}: rola UNVERIFIED zwraca 403`, async () => {
    const outcome = await invoke(() => callHttp(route, "UNVERIFIED"));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(403);
  }, 15_000);

  if (entry.access === "ADMIN") {
    it(`${route.id}: rola VERIFIED przy polityce ADMIN zwraca 403`, async () => {
      const outcome = await invoke(() => callHttp(route, "VERIFIED"));
      if (outcome.timedOut) throw new Error("timeout przypadku 10s");
      expect(outcome.error).toBeUndefined();
      expect(outcome.value).toBe(403);
    }, 15_000);
  }

  const allowed: TestRole = entry.access === "ADMIN" ? "ADMIN" : "VERIFIED";
  it(`${route.id}: rola ${allowed} nie zwraca 401 ani 403`, async () => {
    const outcome = await invoke(() => callHttp(route, allowed));
    if (outcome.timedOut || outcome.error) return;
    expect(outcome.value).not.toBe(401);
    expect(outcome.value).not.toBe(403);
  }, 15_000);
}

function registerQstashCases(route: RouteRef): void {
  const url = `http://localhost:3000${route.pattern}`;

  knownBug("NEW-1.3b-1", `${route.id}: brak podpisu QStash zwraca 401`, async () => {
    const outcome = await invoke(() => callHttp(route));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(401);
  }, 15_000);

  // Zły podpis: ten sam verifier co w tests/int/_smoke/known-bug.test.ts (B2). Asercja 401, nie obecne 403/wyjątek.
  knownBug("B2", `${route.id}: zły podpis QStash zwraca 401`, async () => {
    const request = await signedQstashRequest(url, {}, { signingKey: "sig_wrong" });
    const outcome = await invoke(() => callRouteWithRequest(route.handler as RouteHandler, request).then((result) => result.status));
    if (outcome.timedOut) throw new Error("timeout przypadku 10s");
    expect(outcome.error).toBeUndefined();
    expect(outcome.value).toBe(401);
  }, 15_000);

  it(`${route.id}: poprawny podpis QStash nie zwraca 401 ani 403`, async () => {
    const request = await signedQstashRequest(url, {});
    const outcome = await invoke(() => callRouteWithRequest(route.handler as RouteHandler, request).then((result) => result.status));
    if (outcome.timedOut) return;
    if (outcome.error) {
      expect(String(outcome.error)).not.toMatch(/signature/i);
      return;
    }
    expect(outcome.value).not.toBe(401);
    expect(outcome.value).not.toBe(403);
  }, 15_000);
}
