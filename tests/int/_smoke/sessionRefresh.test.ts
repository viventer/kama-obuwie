import { afterEach, describe, expect, it } from "vitest";
import { getSessionUser, requireUser, AuthorizationError } from "@/server-actions/auth/session";
import { mintEmulatorTokens } from "../../support/firebase";
import { testRedis } from "../../support/redis";
import { createSession, revokeSession } from "../../support/session";
import { withRequest } from "../../support/shims/next/request-context";

/**
 * Ścieżki odświeżania i unieważniania sesji w getSessionUser (prawdziwy Redis, prawdziwy Admin SDK/emulator Auth).
 *
 * JEDYNY uzasadniony wyjątek od zasady "bez stubów": fetch do `*\/securetoken.googleapis.com/v1/token` jest
 * podmieniany. Emulator Auth obsługuje odświeżanie tokenów tylko dla swojego jednego projektu domyślnego, a testy
 * używają osobnych projektów Auth per worker, więc prawdziwe wywołanie jest niemożliwe. Wszystkie inne żądania
 * (Redis, Firestore, Auth) przechodzą do prawdziwego fetch. Odświeżanie samego endpointu jest pokryte w tokenRefresh.test.ts.
 */
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const isSecureToken = (input: RequestInfo | URL): boolean => /\/securetoken\.googleapis\.com\/v1\/token/.test(String(input instanceof Request ? input.url : input));

function interceptSecureToken(respond: () => Response): { calls: () => number } {
  let calls = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!isSecureToken(input)) return realFetch(input, init);
    calls++;
    return Promise.resolve(respond());
  }) as typeof fetch;
  return { calls: () => calls };
}

const sessionKey = (sessionId: string): string => `session:${sessionId}`;

async function expiredSession() {
  const session = await createSession("ADMIN");
  const expired = mintEmulatorTokens({ uid: session.uid, email: session.email }, { expired: true });
  await testRedis().hset(sessionKey(session.sessionId), { firebaseIdToken: expired.idToken, refreshToken: expired.refreshToken });
  return { session, expired };
}

describe("getSessionUser: odświeżanie wygasłego idToken", () => {
  it("odświeża token, przepisuje hash sesji w Redis i zwraca użytkownika", async () => {
    const { session, expired } = await expiredSession();
    const fresh = mintEmulatorTokens({ uid: session.uid, email: session.email });
    const spy = interceptSecureToken(() =>
      Response.json({ id_token: fresh.idToken, refresh_token: "refreshed-refresh-token", access_token: "x", expires_in: "3600", token_type: "Bearer", user_id: session.uid }),
    );

    const user = await withRequest({ cookies: session.cookies }, () => getSessionUser());

    expect(user).toEqual({ userId: session.uid, role: "ADMIN" });
    expect(spy.calls()).toBe(1);
    const stored = await testRedis().hgetall(sessionKey(session.sessionId));
    expect(stored).toMatchObject({ firebaseIdToken: fresh.idToken, refreshToken: "refreshed-refresh-token", role: "ADMIN" });
    expect(stored?.firebaseIdToken).not.toBe(expired.idToken);
  });

  it("gdy odświeżanie się nie powiedzie, usuwa sesję i zwraca null", async () => {
    const { session } = await expiredSession();
    const spy = interceptSecureToken(() => Response.json({ error: { message: "TOKEN_EXPIRED" } }, { status: 400 }));

    const user = await withRequest({ cookies: session.cookies }, () => getSessionUser());

    expect(user).toBeNull();
    expect(spy.calls()).toBe(1);
    expect(await testRedis().exists(sessionKey(session.sessionId))).toBe(0);
  });
});

describe("unieważnienie sesji", () => {
  it("sesja po revokeSession jest odrzucona przez requireUser i usunięta", async () => {
    const session = await createSession("ADMIN");
    await revokeSession(session);
    // Odświeżanie ma się nie udać (token unieważniony), bez wychodzenia do Google.
    interceptSecureToken(() => Response.json({ error: { message: "TOKEN_EXPIRED" } }, { status: 400 }));

    const error = await withRequest({ cookies: session.cookies }, () => requireUser()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
    expect(await testRedis().exists(sessionKey(session.sessionId))).toBe(0);
  });
});
