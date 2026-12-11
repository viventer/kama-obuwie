import { randomUUID } from "node:crypto";
import { POST as login } from "@/app/api/auth/login/route";
import { adminAuth, adminDB } from "@/firebase/firebaseAdmin";
import { type EmulatorTokens, mintEmulatorTokens } from "./firebase";
import { callRoute } from "./route";
import { withRequest } from "./shims/next/request-context";

export type TestRole = "ADMIN" | "VERIFIED" | "UNVERIFIED";

export interface TestSession extends EmulatorTokens {
  uid: string;
  email: string;
  role: TestRole;
  sessionId: string;
  /** Request cookies carrying this session (for `callRoute({ cookies })`). */
  cookies: Record<string, string>;
}

/**
 * A real session: a user in the worker project of the Auth emulator (see `mintEmulatorTokens`), a users/{uid} document
 * with the role, and a Redis session created by the REAL /api/auth/login handler.
 */
export async function createSession(
  role: TestRole = "ADMIN",
): Promise<TestSession> {
  const email = `${role.toLowerCase()}-${randomUUID()}@test.local`;
  const { uid } = await adminAuth.createUser({
    email,
    password: "Test-pass-1!",
  });
  const user = { uid, email, ...mintEmulatorTokens({ uid, email }) };
  // For UNVERIFIED the login handler creates the user document itself.
  if (role !== "UNVERIFIED") {
    await adminDB
      .collection("users")
      .doc(user.uid)
      .set({ email: user.email, role, perms: {} });
  }
  const res = await callRoute(login, {
    method: "POST",
    path: "/api/auth/login",
    body: { idToken: user.idToken, refreshToken: user.refreshToken },
  });
  if (res.status !== 200)
    throw new Error(`Test login failed: ${res.status} ${await res.text()}`);
  const setCookie = res.response.headers
    .getSetCookie()
    .find((c) => c.startsWith("sessionId="));
  const sessionId = setCookie?.split(";")[0]?.slice("sessionId=".length);
  if (!sessionId) throw new Error("Login did not set the sessionId cookie");
  return { ...user, role, sessionId, cookies: { sessionId } };
}

/** Runs `fn` as a user with the given role (request context carrying the session cookie). */
export async function asRole<T>(
  role: TestRole,
  fn: (session: TestSession) => T | Promise<T>,
): Promise<T> {
  const session = await createSession(role);
  return withRequest({ cookies: session.cookies }, () => fn(session));
}

/** Runs `fn` without a session (request context without cookies). */
export function asAnonymous<T>(fn: () => T | Promise<T>): Promise<T> {
  return Promise.resolve(withRequest({}, fn));
}

/**
 * Revokes the session on the Firebase side (revokeRefreshTokens). A token is rejected when auth_time < validSince, both
 * with one-second resolution, and the emulator sets validSince to the user's creation second. So we wait for the next
 * full second BEFORE revoking: the token from `createSession` then has auth_time strictly below validSince.
 */
export async function revokeSession(
  session: Pick<TestSession, "uid">,
): Promise<void> {
  await new Promise((resolve) =>
    setTimeout(resolve, 1000 - (Date.now() % 1000) + 20),
  );
  await adminAuth.revokeRefreshTokens(session.uid);
}
