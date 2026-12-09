import { describe, expect, it } from "vitest";
import { refreshFirebaseIdToken } from "@/lib/firebaseTokenRefresh";

/**
 * Szew S3: odświeżanie idToken idzie do emulatora Auth, nie do Google.
 * Endpointy logowania/odświeżania emulatora obsługują tylko jego projekt domyślny (demo-kama-test), więc
 * użytkownik jest tworzony tam przez REST (nie w projekcie workera); testujemy samą funkcję odświeżania.
 */
const emulator = () => `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const identityToolkit = (path: string) => `${emulator()}/identitytoolkit.googleapis.com/v1/${path}?key=int-dummy-api-key`;

const jwtPayload = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString()) as { sub: string; aud: string };

describe("refreshFirebaseIdToken przez emulator Auth", () => {
  it("wymienia refreshToken na nowy idToken i refreshToken", async () => {
    const email = `refresh-${crypto.randomUUID()}@test.local`;
    const signUp = await fetch(identityToolkit("accounts:signUp"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "Test-pass-1!", returnSecureToken: true }),
    });
    if (!signUp.ok) throw new Error(`Emulator Auth odrzucił signUp: ${signUp.status} ${await signUp.text()} (emulator nie działa? scripts/test/infra.sh status)`);
    const user = (await signUp.json()) as { localId: string; idToken: string; refreshToken: string };
    try {
      const refreshed = await refreshFirebaseIdToken(user.refreshToken);
      expect(jwtPayload(refreshed.id_token).sub).toBe(user.localId);
      expect(refreshed.user_id).toBe(user.localId);
      expect(refreshed.refresh_token).toBeTruthy();
    } finally {
      await fetch(identityToolkit("accounts:delete"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: user.idToken }),
      });
    }
  });

  it("odrzuca nieprawidłowy refreshToken błędem z emulatora (nie z Google)", async () => {
    await expect(refreshFirebaseIdToken("nieprawidlowy")).rejects.toThrow(/Failed to refresh token: 400[\s\S]*INVALID_REFRESH_TOKEN/);
  });

  it("bez FIREBASE_AUTH_EMULATOR_HOST idzie do Google; w produkcji zmienna jest ignorowana", async () => {
    const original = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      throw new Error("blocked");
    }) as typeof fetch;
    const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    try {
      delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
      await refreshFirebaseIdToken("x").catch(() => undefined);
      process.env.FIREBASE_AUTH_EMULATOR_HOST = host;
      process.env.NEXT_PUBLIC_NODE_ENV = "production";
      await refreshFirebaseIdToken("x").catch(() => undefined);
    } finally {
      globalThis.fetch = original;
      process.env.FIREBASE_AUTH_EMULATOR_HOST = host;
      process.env.NEXT_PUBLIC_NODE_ENV = "test";
    }
    expect(urls).toHaveLength(2);
    for (const url of urls) expect(url.startsWith("https://securetoken.googleapis.com/v1/token?key=")).toBe(true);
  });
});
