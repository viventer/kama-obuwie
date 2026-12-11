import { GET as allegroStatus } from "@/app/api/allegro/status/route";
import { GET as connectAllegro } from "@/app/api/auth/allegro/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { adminDB } from "@/firebase/firebaseAdmin";
import { getActor } from "@/server/auth/actor";
import { requireUser } from "@/server/auth/guards";
import {
  type Actor,
  AuthorizationError,
  type Role,
} from "@/server/auth/permissions";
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

export type { TestRole, TestSession };
export { AuthorizationError };

const sessionKey = (sessionId: string) => `session:${sessionId}`;

/** Real login (Auth emulator + POST /api/auth/login) and a Redis session. */
export function loginAs(role: TestRole): Promise<TestSession> {
  return createSession(role);
}

/** requireUser in the context of the session cookie. */
export function readRequiredUser(session: TestSession): Promise<Actor> {
  return withRequest({ cookies: session.cookies }, () => requireUser());
}

/** getActor in the context of the session cookie (null when the session is invalid). */
export function readActor(session: TestSession): Promise<Actor | null> {
  return withRequest({ cookies: session.cookies }, () => getActor());
}

/** Writes the role field that logins stored in the Redis session before roles were read from the user document. */
export async function installLegacySessionRole(
  session: TestSession,
  role: Role,
): Promise<void> {
  await testRedis().hset(sessionKey(session.sessionId), { role });
}

export async function changeStoredRole(uid: string, role: Role): Promise<void> {
  await adminDB.collection("users").doc(uid).update({ role });
}

export async function deleteUserDocument(uid: string): Promise<void> {
  await adminDB.collection("users").doc(uid).delete();
}

/** The status of the route that was open only to ADMIN. Without the `account` query an allowed request ends with 400. */
export async function connectAllegroStatus(
  session: TestSession,
): Promise<number> {
  const result = await callRoute(connectAllegro, {
    method: "GET",
    path: "/api/auth/allegro",
    cookies: session.cookies,
  });
  return result.status;
}

export async function redisSession(
  sessionId: string,
): Promise<Record<string, unknown> | null> {
  const value = await testRedis().hgetall<Record<string, unknown>>(
    sessionKey(sessionId),
  );
  return value && Object.keys(value).length > 0 ? value : null;
}

export async function sessionExists(sessionId: string): Promise<boolean> {
  return (await testRedis().exists(sessionKey(sessionId))) > 0;
}

/** Role stored in users/{uid} (an UNVERIFIED login creates the document itself). */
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

/** An idToken the emulator will not accept. */
export function loginWithInvalidToken(): Promise<RouteResult> {
  return callRoute(loginRoute, {
    method: "POST",
    path: "/api/auth/login",
    body: { idToken: "not-a-jwt", refreshToken: "fixture-refresh" },
  });
}

/** Replaces the stored idToken with an expired one. The refresh fails for the worker project, so the session must disappear. */
export async function installExpiredIdToken(
  session: TestSession,
): Promise<void> {
  const expired = mintEmulatorTokens(
    { uid: session.uid, email: session.email },
    { expired: true },
  );
  await testRedis().hset(sessionKey(session.sessionId), {
    firebaseIdToken: expired.idToken,
    refreshToken: expired.refreshToken,
  });
}

/** Waits for the next second and revokes the user's Firebase tokens. */
export function revokeUserSession(session: TestSession): Promise<void> {
  return revokeSession(session);
}

/**
 * AL1 token only in Firestore (Redis empty); the values are fixtures, not an Allegro token.
 */
export async function seedAllegroTokenOnlyInFirestore(): Promise<void> {
  await testRedis().del("allegroAuthData");
  await adminDB
    .collection("allegroAuthData")
    .doc("tokens")
    .set({
      AL1: {
        accessToken: "fixture-access-token",
        refreshToken: "fixture-refresh-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      },
    });
}

export interface AllegroStatusBody {
  AL1?: boolean;
  configured?: { AL1?: boolean };
}

/** Reads the status route with dummy AL1 credentials set: without them AL1 is "true" because the account is unconfigured, not because of a token. */
export async function readAllegroStatus(
  session: TestSession,
): Promise<{ status: number; body: AllegroStatusBody }> {
  const previous = {
    id: process.env.AL1_CLIENT_ID,
    secret: process.env.AL1_CLIENT_SECRET,
  };
  process.env.AL1_CLIENT_ID = "fixture-client-id";
  process.env.AL1_CLIENT_SECRET = "fixture-client-secret";
  try {
    const result = await callRoute(allegroStatus, {
      method: "GET",
      path: "/api/allegro/status",
      cookies: session.cookies,
    });
    return {
      status: result.status,
      body: await result.json<AllegroStatusBody>(),
    };
  } finally {
    restoreEnv("AL1_CLIENT_ID", previous.id);
    restoreEnv("AL1_CLIENT_SECRET", previous.secret);
  }
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
