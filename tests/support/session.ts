import { randomUUID } from "node:crypto";
import { adminAuth, adminDB } from "@/firebase/firebaseAdmin";
import { POST as login } from "@/app/api/auth/login/route";
import { mintEmulatorTokens, type EmulatorTokens } from "./firebase";
import { callRoute } from "./route";
import { withRequest } from "./shims/next/request-context";

export type TestRole = "ADMIN" | "VERIFIED" | "UNVERIFIED";

export interface TestSession extends EmulatorTokens {
  uid: string;
  email: string;
  role: TestRole;
  sessionId: string;
  /** Ciasteczka żądania z tą sesją (do `callRoute({ cookies })`). */
  cookies: Record<string, string>;
}

/**
 * Prawdziwa sesja: użytkownik w emulatorze Auth (projekt workera; token w formacie emulatora, patrz `mintEmulatorTokens`), dokument users/{uid} z rolą i sesja w Redis
 * założona przez PRAWDZIWY handler /api/auth/login (rola trafia do sesji z dokumentu użytkownika).
 */
export async function createSession(role: TestRole = "ADMIN"): Promise<TestSession> {
  const email = `${role.toLowerCase()}-${randomUUID()}@test.local`;
  const { uid } = await adminAuth.createUser({ email, password: "Test-pass-1!" });
  const user = { uid, email, ...mintEmulatorTokens({ uid, email }) };
  // Dla UNVERIFIED login sam zakłada dokument z rolą UNVERIFIED.
  if (role !== "UNVERIFIED") {
    await adminDB.collection("users").doc(user.uid).set({ email: user.email, role, perms: {} });
  }
  const res = await callRoute(login, {
    method: "POST",
    path: "/api/auth/login",
    body: { idToken: user.idToken, refreshToken: user.refreshToken },
  });
  if (res.status !== 200) throw new Error(`Logowanie testowe nieudane: ${res.status} ${await res.text()}`);
  const setCookie = res.response.headers.getSetCookie().find((c) => c.startsWith("sessionId="));
  const sessionId = setCookie?.split(";")[0]?.slice("sessionId=".length);
  if (!sessionId) throw new Error("Login nie ustawił ciasteczka sessionId");
  return { ...user, role, sessionId, cookies: { sessionId } };
}

/** Wykonuje `fn` jako użytkownik z daną rolą (kontekst żądania z ciasteczkiem sesji). */
export async function asRole<T>(role: TestRole, fn: (session: TestSession) => T | Promise<T>): Promise<T> {
  const session = await createSession(role);
  return withRequest({ cookies: session.cookies }, () => fn(session));
}

/** Wykonuje `fn` bez sesji (kontekst żądania bez ciasteczek). */
export function asAnonymous<T>(fn: () => T | Promise<T>): Promise<T> {
  return Promise.resolve(withRequest({}, fn));
}

/**
 * Unieważnia sesję po stronie Firebase (revokeRefreshTokens). Token jest odrzucany, gdy auth_time < validSince, a obie
 * wartości mają rozdzielczość sekundy (emulator ustawia też validSince = sekunda utworzenia użytkownika, więc nie
 * da się mintować tokenu z auth_time wstecz). Dlatego czekamy do następnej pełnej sekundy PRZED unieważnieniem:
 * token z `createSession` ma wtedy auth_time ściśle mniejszy niż validSince. Tokeny mintowane po powrocie
 * z funkcji (ta sama sekunda co validSince) są już ważne.
 */
export async function revokeSession(session: Pick<TestSession, "uid">): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 1000 - (Date.now() % 1000) + 20));
  await adminAuth.revokeRefreshTokens(session.uid);
}
