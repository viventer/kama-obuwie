import { afterEach, expect, it } from "vitest";
import { getSessionUser } from "@/server-actions/auth/session";
import { mintEmulatorTokens } from "../../support/firebase";
import { testRedis } from "../../support/redis";
import { createSession } from "../../support/session";
import { withRequest } from "../../support/shims/next/request-context";

// The only fetch stub in int tests: the Auth emulator refreshes tokens only for its default project, while tests use one
// Auth project per worker. Every other request (Redis, Firestore, Auth) goes to the real fetch.
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

it("getSessionUser refreshes an expired idToken, rewrites the Redis session and returns the user", async () => {
  const session = await createSession("ADMIN");
  const key = `session:${session.sessionId}`;
  const expired = mintEmulatorTokens(
    { uid: session.uid, email: session.email },
    { expired: true },
  );
  await testRedis().hset(key, {
    firebaseIdToken: expired.idToken,
    refreshToken: expired.refreshToken,
  });
  const fresh = mintEmulatorTokens({ uid: session.uid, email: session.email });
  let refreshCalls = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (
      !/\/securetoken\.googleapis\.com\/v1\/token/.test(
        String(input instanceof Request ? input.url : input),
      )
    ) {
      return realFetch(input, init);
    }
    refreshCalls++;
    return Promise.resolve(
      Response.json({
        id_token: fresh.idToken,
        refresh_token: "refreshed-refresh-token",
        user_id: session.uid,
      }),
    );
  }) as typeof fetch;

  const user = await withRequest({ cookies: session.cookies }, () =>
    getSessionUser(),
  );

  expect(user).toEqual({ userId: session.uid, role: "ADMIN" });
  expect(refreshCalls).toBe(1);
  expect(await testRedis().hgetall(key)).toMatchObject({
    firebaseIdToken: fresh.idToken,
    refreshToken: "refreshed-refresh-token",
    role: "ADMIN",
  });
});
