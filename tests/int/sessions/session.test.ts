import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  installExpiredIdToken,
  loginAs,
  loginWithInvalidToken,
  logout,
  readRequiredUser,
  readSessionUser,
  redisSession,
  revokeUserSession,
  sessionExists,
  storedUserRole,
} from "../../drivers/auth";

async function authorizationCode(
  promise: Promise<unknown>,
): Promise<string | undefined> {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AuthorizationError);
  return (error as AuthorizationError).code;
}

describe("sessions", () => {
  it("login stores the session in Redis and requireUser returns the role from the user document", async () => {
    const session = await loginAs("ADMIN");

    expect(await redisSession(session.sessionId)).toMatchObject({
      userId: session.uid,
      role: "ADMIN",
    });
    await expect(readRequiredUser(session)).resolves.toEqual({
      userId: session.uid,
      role: "ADMIN",
    });
    expect(await storedUserRole(session.uid)).toBe("ADMIN");
  });

  it("a first login creates an UNVERIFIED user who is rejected where a role is required", async () => {
    const session = await loginAs("UNVERIFIED");

    expect(await storedUserRole(session.uid)).toBe("UNVERIFIED");
    await expect(readSessionUser(session)).resolves.toEqual({
      userId: session.uid,
      role: "UNVERIFIED",
    });
    expect(await authorizationCode(readRequiredUser(session))).toBe(
      "FORBIDDEN",
    );
  });

  it("VERIFIED passes the default role check but not an ADMIN-only one", async () => {
    const session = await loginAs("VERIFIED");

    await expect(readRequiredUser(session)).resolves.toMatchObject({
      role: "VERIFIED",
    });
    expect(await authorizationCode(readRequiredUser(session, ["ADMIN"]))).toBe(
      "FORBIDDEN",
    );
  });

  it("a rejected token does not create a session", async () => {
    expect((await loginWithInvalidToken()).status).toBe(401);
  });

  it("logout removes the Redis session", async () => {
    const session = await loginAs("ADMIN");

    expect((await logout(session)).status).toBe(200);
    expect(await sessionExists(session.sessionId)).toBe(false);
    expect(await authorizationCode(readRequiredUser(session))).toBe(
      "UNAUTHORIZED",
    );
  });

  it("an expired idToken and a session revoked in Firebase are both rejected and removed", async () => {
    const expired = await loginAs("ADMIN");
    await installExpiredIdToken(expired);
    const revoked = await loginAs("ADMIN");
    await revokeUserSession(revoked);

    for (const session of [expired, revoked]) {
      expect(await authorizationCode(readRequiredUser(session))).toBe(
        "UNAUTHORIZED",
      );
      expect(await sessionExists(session.sessionId)).toBe(false);
    }
  });
});
