import { describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import {
  changeStoredRole,
  connectAllegroStatus,
  deleteUserDocument,
  installExpiredIdToken,
  installLegacySessionRole,
  loginAs,
  loginWithInvalidToken,
  logout,
  readActor,
  readRequiredUser,
  redisSession,
  revokeUserSession,
  sessionExists,
  storedUserRole,
} from "../../drivers/auth";

async function authorizationCode(
  promise: Promise<unknown>,
): Promise<string | undefined> {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

describe("sessions", () => {
  it("login stores the session in Redis and requireUser returns the role from the user document", async () => {
    const session = await loginAs("ADMIN");

    expect(await redisSession(session.sessionId)).toMatchObject({
      userId: session.uid,
    });
    await expect(readRequiredUser(session)).resolves.toEqual({
      kind: "user",
      userId: session.uid,
      role: "ADMIN",
    });
    expect(await storedUserRole(session.uid)).toBe("ADMIN");
  });

  it("a first login creates an UNVERIFIED user who is rejected where a role is required", async () => {
    const session = await loginAs("UNVERIFIED");

    expect(await storedUserRole(session.uid)).toBe("UNVERIFIED");
    await expect(readActor(session)).resolves.toEqual({
      kind: "user",
      userId: session.uid,
      role: "UNVERIFIED",
    });
    expect(await authorizationCode(readRequiredUser(session))).toBe(
      "FORBIDDEN",
    );
  });

  it("VERIFIED has the same access as ADMIN, also where only ADMIN was allowed", async () => {
    const verified = await loginAs("VERIFIED");

    await expect(readRequiredUser(verified)).resolves.toMatchObject({
      role: "VERIFIED",
    });
    expect(await connectAllegroStatus(verified)).toBe(400);
    expect(await connectAllegroStatus(await loginAs("UNVERIFIED"))).toBe(403);
  });

  it("a role revoked in the database stops working on the next request, also in a session from before this rule", async () => {
    const session = await loginAs("ADMIN");
    await installLegacySessionRole(session, "ADMIN");
    await expect(readRequiredUser(session)).resolves.toMatchObject({
      role: "ADMIN",
    });

    await changeStoredRole(session.uid, "UNVERIFIED");
    expect(await authorizationCode(readRequiredUser(session))).toBe(
      "FORBIDDEN",
    );

    await deleteUserDocument(session.uid);
    expect(await authorizationCode(readRequiredUser(session))).toBe(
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
