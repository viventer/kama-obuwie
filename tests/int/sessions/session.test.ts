import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  currentUser,
  deleteSessionRecord,
  installExpiredIdToken,
  loginAs,
  loginWithInvalidToken,
  logout,
  readRequiredUser,
  readRequiredUserAnonymous,
  readSessionUser,
  redisSession,
  revokeUserSession,
  sessionExists,
  storedUserRole,
} from "../../drivers/auth";

describe("logowanie zakłada sesję", () => {
  it("zapisuje sesję w Redis, a requireUser zwraca rolę z dokumentu użytkownika", async () => {
    const session = await loginAs("ADMIN");

    expect(await redisSession(session.sessionId)).toMatchObject({
      userId: session.uid,
      role: "ADMIN",
    });
    await expect(readRequiredUser(session)).resolves.toEqual({ userId: session.uid, role: "ADMIN" });
    expect(await storedUserRole(session.uid)).toBe("ADMIN");
  });

  it("pierwsze logowanie bez dokumentu użytkownika tworzy rolę UNVERIFIED", async () => {
    const session = await loginAs("UNVERIFIED");

    expect(await storedUserRole(session.uid)).toBe("UNVERIFIED");
    expect(await redisSession(session.sessionId)).toMatchObject({ role: "UNVERIFIED" });
    await expect(readSessionUser(session)).resolves.toEqual({ userId: session.uid, role: "UNVERIFIED" });
  });

  it("odrzucony token nie zakłada sesji", async () => {
    const result = await loginWithInvalidToken();
    expect(result.status).toBe(401);
  });
});

describe("brak sesji i zła rola", () => {
  it("bez sesji requireUser rzuca UNAUTHORIZED", async () => {
    const error = await readRequiredUserAnonymous().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
  });

  it("UNVERIFIED ma sesję, ale nie rolę ADMIN", async () => {
    const session = await loginAs("UNVERIFIED");

    await expect(readSessionUser(session)).resolves.toMatchObject({ role: "UNVERIFIED" });
    const error = await readRequiredUser(session, ["ADMIN"]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("FORBIDDEN");
  });

  it("VERIFIED przechodzi domyślny requireUser i nie przechodzi roli wyłącznie ADMIN", async () => {
    const session = await loginAs("VERIFIED");

    await expect(readRequiredUser(session)).resolves.toMatchObject({ role: "VERIFIED" });
    const error = await readRequiredUser(session, ["ADMIN"]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("FORBIDDEN");
  });

  it("GET /api/auth/me bez ciasteczka zwraca pustego użytkownika, a z sesją rolę", async () => {
    const anonymous = await currentUser();
    expect(anonymous.status).toBe(200);
    expect(await anonymous.json()).toEqual({ user: null });

    const session = await loginAs("VERIFIED");
    const authed = await currentUser(session);
    expect(authed.status).toBe(200);
    expect(await authed.json()).toMatchObject({ user: { uid: session.uid, role: "VERIFIED" } });
  });
});

describe("wygasła sesja", () => {
  it("po wylogowaniu klucz Redis znika i requireUser rzuca UNAUTHORIZED", async () => {
    const session = await loginAs("ADMIN");

    const result = await logout(session);
    expect(result.status).toBe(200);
    expect(await sessionExists(session.sessionId)).toBe(false);

    const error = await readRequiredUser(session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
  });

  it("ciasteczko bez rekordu w Redis jest odrzucane", async () => {
    const session = await loginAs("ADMIN");
    await deleteSessionRecord(session);

    const error = await readRequiredUser(session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
  });

  it("wygasły idToken jest odrzucany, a sesja usuwana", async () => {
    const session = await loginAs("ADMIN");
    await installExpiredIdToken(session);

    const error = await readRequiredUser(session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
    expect(await sessionExists(session.sessionId)).toBe(false);
  });

  it("sesja unieważniona w Firebase jest odrzucana", async () => {
    const session = await loginAs("ADMIN");
    await revokeUserSession(session);

    const error = await readRequiredUser(session).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
    expect(await sessionExists(session.sessionId)).toBe(false);
  });
});
