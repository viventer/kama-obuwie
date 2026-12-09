import { GET as allegroStatus } from "@/app/api/allegro/status/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { GET as meRoute } from "@/app/api/auth/me/route";
import { adminDB } from "@/firebase/firebaseAdmin";
import {
  AuthorizationError,
  getSessionUser,
  requireUser,
  type SessionUser,
} from "@/server-actions/auth/session";
import { mintEmulatorTokens } from "../support/firebase";
import { testRedis } from "../support/redis";
import { callRoute, type RouteResult } from "../support/route";
import {
  createSession,
  revokeSession,
  type TestRole,
  type TestSession,
} from "../support/session";
import { withRequest } from "../support/shims/next/request-context";

export type { SessionUser, TestRole, TestSession };
export { AuthorizationError };

const sessionKey = (sessionId: string) => `session:${sessionId}`;

/** Prawdziwe logowanie (emulator Auth + POST /api/auth/login) i sesja w Redis. */
export function loginAs(role: TestRole): Promise<TestSession> {
  return createSession(role);
}

/** requireUser w kontekście ciasteczka sesji. */
export function readRequiredUser(session: TestSession, roles?: string[]): Promise<SessionUser> {
  return withRequest({ cookies: session.cookies }, () => requireUser(roles));
}

/** requireUser bez ciasteczka. */
export function readRequiredUserAnonymous(roles?: string[]): Promise<SessionUser> {
  return withRequest({}, () => requireUser(roles));
}

/** getSessionUser w kontekście ciasteczka (null, gdy sesja nieważna). */
export function readSessionUser(session: TestSession): Promise<SessionUser | null> {
  return withRequest({ cookies: session.cookies }, () => getSessionUser());
}

export async function redisSession(sessionId: string): Promise<Record<string, unknown> | null> {
  const value = await testRedis().hgetall<Record<string, unknown>>(sessionKey(sessionId));
  return value && Object.keys(value).length > 0 ? value : null;
}

export async function sessionExists(sessionId: string): Promise<boolean> {
  return (await testRedis().exists(sessionKey(sessionId))) > 0;
}

/** Rola zapisana w users/{uid} (login UNVERIFIED zakłada dokument sam). */
export async function storedUserRole(uid: string): Promise<string | undefined> {
  const doc = await adminDB.collection("users").doc(uid).get();
  const role = doc.data()?.role;
  return typeof role === "string" ? role : undefined;
}

export function logout(session: TestSession): Promise<RouteResult> {
  return callRoute(logoutRoute, {
    method: "POST",
    path: "/api/auth/logout",
    cookies: session.cookies,
  });
}

export function currentUser(session?: TestSession): Promise<RouteResult> {
  return callRoute(meRoute, {
    method: "GET",
    path: "/api/auth/me",
    cookies: session?.cookies,
  });
}

/** idToken, którego emulator nie przyjmie. */
export function loginWithInvalidToken(): Promise<RouteResult> {
  return callRoute(loginRoute, {
    method: "POST",
    path: "/api/auth/login",
    body: { idToken: "not-a-jwt", refreshToken: "fixture-refresh" },
  });
}

/**
 * Podmienia idToken w Redis na wygasły (format emulatora). Odświeżenie idzie w emulator Auth
 * i dla projektu workera się nie udaje, więc sesja ma zniknąć.
 */
export async function installExpiredIdToken(session: TestSession): Promise<void> {
  const expired = mintEmulatorTokens({ uid: session.uid, email: session.email }, { expired: true });
  await testRedis().hset(sessionKey(session.sessionId), {
    firebaseIdToken: expired.idToken,
    refreshToken: expired.refreshToken,
  });
}

/** Czeka do następnej sekundy i unieważnia tokeny Firebase użytkownika. */
export function revokeUserSession(session: TestSession): Promise<void> {
  return revokeSession(session);
}

export async function deleteSessionRecord(session: TestSession): Promise<void> {
  await testRedis().del(sessionKey(session.sessionId));
}

/**
 * Token AL1 tylko w Firestore (Redis pusty). Wartości to fixture, nie token Allegro.
 * Ustawia atrapę AL1_CLIENT_ID/SECRET na czas odczytu, bo bez nich trasa zwraca AL1:true
 * z powodu „konto nieskonfigurowane”, a nie z powodu tokenu.
 */
export async function seedAllegroTokenOnlyInFirestore(): Promise<void> {
  await testRedis().del("allegroAuthData");
  await adminDB.collection("allegroAuthData").doc("tokens").set({
    AL1: {
      accessToken: "fixture-access-token",
      refreshToken: "fixture-refresh-token",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    },
  });
}

export async function readAllegroStatus(session: TestSession): Promise<{ status: number; body: AllegroStatusBody }> {
  const previousId = process.env.AL1_CLIENT_ID;
  const previousSecret = process.env.AL1_CLIENT_SECRET;
  process.env.AL1_CLIENT_ID = "fixture-client-id";
  process.env.AL1_CLIENT_SECRET = "fixture-client-secret";
  try {
    // guardRoute czyta cookies() z kontekstu żądania, nie z nagłówka Cookie.
    const result = await withRequest({ cookies: session.cookies }, () =>
      callRoute(allegroStatus, {
        method: "GET",
        path: "/api/allegro/status",
        cookies: session.cookies,
      }),
    );
    return { status: result.status, body: await result.json<AllegroStatusBody>() };
  } finally {
    restoreEnv("AL1_CLIENT_ID", previousId);
    restoreEnv("AL1_CLIENT_SECRET", previousSecret);
  }
}

export interface AllegroStatusBody {
  AL1?: boolean;
  configured?: { AL1?: boolean };
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
