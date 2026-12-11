import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { adminAuth, adminDB } from "@/firebase/firebaseAdmin";
import { refreshFirebaseIdToken } from "@/lib/firebaseTokenRefresh";
import type { Actor, Role } from "@/server/auth/permissions";
import { redis } from "@/upstash/redis";

type SystemActor = Extract<Actor, { kind: "system" }>;

const systemScope = new AsyncLocalStorage<SystemActor>();

/**
 * Runs `fn` as a system actor: every check inside it passes without a session. Call it ONLY after the caller has been
 * verified, e.g. by the QStash signature. The actor is a scope and not a parameter, because the functions it has to
 * reach are exports of "use server" files, where a client could send any argument.
 */
export function runAsSystem<T>(
  name: SystemActor["name"],
  fn: () => Promise<T>,
): Promise<T> {
  return systemScope.run({ kind: "system", name }, fn);
}

/**
 * Who makes this request, or null without a valid session. No redirects.
 *
 * The session and the role are read once per request. React `cache` would do that only while rendering: in route
 * handlers and server actions it calls the function every time. Next returns the same cookie store for the whole request
 * in all three cases, so it is the key here.
 */
export async function getActor(): Promise<Actor | null> {
  const system = systemScope.getStore();
  if (system) return system;

  const cookieStore = await cookies();
  let actor = requestActors.get(cookieStore);
  if (!actor) {
    actor = readSessionActor(cookieStore.get("sessionId")?.value);
    requestActors.set(cookieStore, actor);
  }
  return actor;
}

const requestActors = new WeakMap<object, Promise<Actor | null>>();

async function readSessionActor(
  sessionId: string | undefined,
): Promise<Actor | null> {
  if (!sessionId) return null;
  const userId = await readSessionUserId(sessionId);
  return userId ? { kind: "user", userId, role: await readRole(userId) } : null;
}

/**
 * The role comes from the user document and never from the session, so a revoked role stops working at once. Sessions
 * created by older code still hold a `role` field; it is ignored. Without a document there is no access.
 */
async function readRole(userId: string): Promise<Role> {
  const snapshot = await adminDB.collection("users").doc(userId).get();
  const role: unknown = snapshot.data()?.role;
  return role === "ADMIN" || role === "VERIFIED" ? role : "UNVERIFIED";
}

/** Validates the Redis session and its Firebase token, refreshing the token when it has expired. */
async function readSessionUserId(sessionId: string): Promise<string | null> {
  const key = `session:${sessionId}`;
  const session = await redis.hgetall<Record<string, string>>(key);

  if (!session?.firebaseIdToken) {
    await redis.del(key);
    return null;
  }

  try {
    return (await adminAuth.verifyIdToken(session.firebaseIdToken, true)).uid;
  } catch (error) {
    console.error("Token verification failed:", error);
  }

  if (!session.refreshToken) {
    await redis.del(key);
    return null;
  }

  try {
    const refreshed = await refreshFirebaseIdToken(session.refreshToken);
    await redis.hset(key, {
      firebaseIdToken: refreshed.id_token,
      refreshToken: refreshed.refresh_token,
    });
    return (await adminAuth.verifyIdToken(refreshed.id_token, true)).uid;
  } catch (error) {
    console.error("Server-side token refresh failed:", error);
    await redis.del(key);
    return null;
  }
}
