import { mkdirSync, writeFileSync } from "node:fs";
import { ADMIN_EMAIL, ADMIN_UID, BASE_URL, STORAGE_STATE } from "./constants";

async function signIn(customToken: string): Promise<{ idToken: string; refreshToken: string }> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!key) throw new Error("Brak NEXT_PUBLIC_FIREBASE_API_KEY.");
  let response: Response;
  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: customToken, returnSecureToken: true }),
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    throw new Error("signInWithCustomToken: błąd sieci.");
  }
  if (!response.ok) throw new Error(`signInWithCustomToken HTTP ${response.status}.`);
  const body = (await response.json()) as { idToken?: unknown; refreshToken?: unknown };
  if (typeof body.idToken !== "string" || typeof body.refreshToken !== "string") {
    throw new Error("signInWithCustomToken nie zwrócił tokenów.");
  }
  return { idToken: body.idToken, refreshToken: body.refreshToken };
}

async function ensureAuthUser(): Promise<void> {
  const { adminAuth } = await import("@/firebase/firebaseAdmin");
  try {
    await adminAuth.getUser(ADMIN_UID);
    await adminAuth.updateUser(ADMIN_UID, { email: ADMIN_EMAIL, emailVerified: true, displayName: "E2E Admin" });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "auth/user-not-found") throw new Error(`Auth admina E2E: ${code ?? "błąd"}.`);
    await adminAuth.createUser({
      uid: ADMIN_UID,
      email: ADMIN_EMAIL,
      emailVerified: true,
      displayName: "E2E Admin",
    });
  }
}

function writeState(sessionId: string): void {
  mkdirSync("test-results", { recursive: true });
  writeFileSync(
    STORAGE_STATE,
    JSON.stringify({
      cookies: [
        {
          name: "sessionId",
          value: sessionId,
          domain: "localhost",
          path: "/",
          expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
          httpOnly: true,
          secure: false,
          sameSite: "Strict",
        },
      ],
      origins: [],
    }),
  );
}

async function get(path: string, cookie: string, timeoutMs: number): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    headers: { cookie },
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Custom token → POST /api/auth/login → storageState. Potem jeden GET rozgrzewający cache AL1. */
export async function loginAndWarm(): Promise<void> {
  await ensureAuthUser();
  const { adminAuth } = await import("@/firebase/firebaseAdmin");
  const tokens = await signIn(await adminAuth.createCustomToken(ADMIN_UID));
  const login = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(tokens),
    signal: AbortSignal.timeout(60_000),
  });
  if (!login.ok) throw new Error(`POST /api/auth/login HTTP ${login.status}.`);
  const raw = login.headers.getSetCookie().find((line) => line.startsWith("sessionId="));
  const sessionId = raw?.split(";")[0]?.slice("sessionId=".length);
  if (!sessionId) throw new Error("Login nie ustawił ciasteczka sessionId.");
  writeState(sessionId);
  const cookie = `sessionId=${sessionId}`;

  // /api/allegro/categories bierze token klienta, nie usera, więc nie wypełnia cache B18.
  const warm = await get("/api/allegro/shipping-rates", cookie, 120_000);
  const status = await get("/api/allegro/status", cookie, 60_000);
  const body = (await status.json().catch(() => null)) as { AL1?: unknown } | null;
  if (!status.ok || body?.AL1 !== true) {
    throw new Error(`Cache Allegro nie jest ciepły (shipping-rates HTTP ${warm.status}, status HTTP ${status.status}).`);
  }
  console.log("login ok, cache AL1 ciepły");

  for (const path of ["/", "/admin-panel/orders/processing"]) {
    const response = await get(path, cookie, 180_000);
    if (response.status !== 200) {
      throw new Error(`Rozgrzanie ${path} HTTP ${response.status}.`);
    }
  }
  console.log("trasy rozgrzane");
}
