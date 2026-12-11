import { afterAll, expect, it } from "vitest";
import {
  clearTokenCaches,
  readAccessToken,
  readAccessTokenOf,
  returnFromAllegro,
  startAllegro,
  startConnecting,
  storedTokens,
  storeExpiredToken,
} from "../../drivers/allegro";
import { loginAs, logout } from "../../drivers/auth";

const allegro = await startAllegro();
afterAll(() => allegro.close());

it("the account is connected once per state: a wrong, reused or logged-out state is refused before the code is used", async () => {
  const session = await loginAs("ADMIN");
  const state = await startConnecting(session);
  const abandoned = await startConnecting(session);

  expect(state).not.toBe(session.sessionId);
  expect((await returnFromAllegro(session.sessionId)).status).toBe(401);
  expect(allegro.tokenRequests).toHaveLength(0);

  const connected = await returnFromAllegro(state);
  expect(connected.response.headers.get("location")).toMatch(/\/admin-panel$/);
  expect(await storedTokens()).toMatchObject({
    accessToken: "access-1",
    refreshToken: "refresh-1",
  });

  expect((await returnFromAllegro(state)).status).toBe(401);
  await logout(session);
  expect((await returnFromAllegro(abandoned)).status).toBe(401);
  expect(allegro.tokenRequests).toHaveLength(1);
});

it("an expired token is refreshed once and the new refresh token is stored for other instances", async () => {
  await storeExpiredToken(allegro.refreshToken);
  const before = allegro.tokenRequests.length;

  const token = await readAccessToken();
  expect(await storedTokens()).toMatchObject({
    accessToken: token,
    refreshToken: allegro.refreshToken,
  });

  await clearTokenCaches();
  expect(await readAccessToken()).toBe(token);
  expect(allegro.tokenRequests).toHaveLength(before + 1);
});

it("a refused refresh does not leak the token, and an unknown account is refused", async () => {
  await storeExpiredToken("used-refresh-token");

  const error: unknown = await readAccessToken().catch((e: unknown) => e);

  expect(String(error)).toContain("invalid_grant");
  expect(String((error as Error).stack)).not.toContain("used-refresh-token");
  await expect(readAccessTokenOf("AL2")).rejects.toMatchObject({
    code: "INVALID",
  });
});
