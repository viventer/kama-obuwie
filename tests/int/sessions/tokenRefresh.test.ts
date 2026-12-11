import { expect, it } from "vitest";
import { refreshFirebaseIdToken } from "@/server/auth/firebaseTokenRefresh";

// Auth emulator login and refresh work only for its default project, so the user is created there over REST.
const identityToolkit = (path: string) =>
  `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/${path}?key=int-dummy-api-key`;
const post = (path: string, body: unknown) =>
  fetch(identityToolkit(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const jwtSubject = (jwt: string) =>
  (
    JSON.parse(
      Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString(),
    ) as { sub: string }
  ).sub;

it("refreshFirebaseIdToken exchanges a refresh token for a new idToken through the Auth emulator", async () => {
  const signUp = await post("accounts:signUp", {
    email: `refresh-${crypto.randomUUID()}@test.local`,
    password: "Test-pass-1!",
    returnSecureToken: true,
  });
  if (!signUp.ok)
    throw new Error(
      `Auth emulator rejected signUp: ${signUp.status} ${await signUp.text()}`,
    );
  const user = (await signUp.json()) as {
    localId: string;
    idToken: string;
    refreshToken: string;
  };
  try {
    const refreshed = await refreshFirebaseIdToken(user.refreshToken);
    expect(jwtSubject(refreshed.id_token)).toBe(user.localId);
    expect(refreshed.user_id).toBe(user.localId);
    expect(refreshed.refresh_token).toBeTruthy();
  } finally {
    await post("accounts:delete", { idToken: user.idToken });
  }
});
