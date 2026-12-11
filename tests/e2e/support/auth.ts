import { mkdirSync, writeFileSync } from "node:fs";
import { ADMIN_EMAIL, ADMIN_UID, BASE_URL, STORAGE_STATE } from "./constants";

async function signIn(
  customToken: string,
): Promise<{ idToken: string; refreshToken: string }> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "";
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok)
    throw new Error(`signInWithCustomToken HTTP ${response.status}.`);
  const body = (await response.json()) as {
    idToken?: unknown;
    refreshToken?: unknown;
  };
  if (
    typeof body.idToken !== "string" ||
    typeof body.refreshToken !== "string"
  ) {
    throw new Error("signInWithCustomToken returned no tokens.");
  }
  return { idToken: body.idToken, refreshToken: body.refreshToken };
}

async function ensureAuthUser(): Promise<void> {
  const { adminAuth } = await import("@/firebase/firebaseAdmin");
  const profile = {
    email: ADMIN_EMAIL,
    emailVerified: true,
    displayName: "E2E Admin",
  };
  try {
    await adminAuth.updateUser(ADMIN_UID, profile);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== "auth/user-not-found")
      throw new Error(`E2E admin Auth: ${code ?? "error"}.`);
    await adminAuth.createUser({ uid: ADMIN_UID, ...profile });
  }
}

function writeState(sessionId: string): void {
  mkdirSync("test-results", { recursive: true });
  const cookie = {
    name: "sessionId",
    value: sessionId,
    domain: "localhost",
    path: "/",
    expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    httpOnly: true,
    secure: false,
    sameSite: "Strict",
  };
  writeFileSync(
    STORAGE_STATE,
    JSON.stringify({ cookies: [cookie], origins: [] }),
  );
}

function get(
  path: string,
  sessionId: string,
  timeoutMs: number,
): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    headers: { cookie: `sessionId=${sessionId}` },
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Custom token → POST /api/auth/login → storageState, then warms the AL1 cache and compiles the panel routes. */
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
  const raw = login.headers
    .getSetCookie()
    .find((line) => line.startsWith("sessionId="));
  const sessionId = raw?.split(";")[0]?.slice("sessionId=".length);
  if (!sessionId) throw new Error("Login did not set the sessionId cookie.");
  writeState(sessionId);

  // /api/allegro/categories uses the client token, not the user token, so it does not fill the B18 cache.
  await get("/api/allegro/shipping-rates", sessionId, 120_000);
  const status = await get("/api/allegro/status", sessionId, 60_000);
  const body = (await status.json().catch(() => null)) as {
    AL1?: unknown;
  } | null;
  if (!status.ok || body?.AL1 !== true)
    throw new Error(
      `The Allegro AL1 cache is cold (status HTTP ${status.status}).`,
    );

  for (const path of [
    "/",
    "/admin-panel/orders/processing",
    "/admin-panel/orders/new",
  ]) {
    const response = await get(path, sessionId, 180_000);
    if (response.status !== 200)
      throw new Error(`Warming ${path} returned HTTP ${response.status}.`);
  }
}
