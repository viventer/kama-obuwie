import { flushRedis } from "./redis";

/** Emulatory Firebase workera: wszystko przez REST emulatora, bez Admin SDK (bezpieczne do wołania przed importem aplikacji). */
function emulator(host: string | undefined, name: string): string {
  if (!host) throw new Error(`${name} nieustawione (brak env/int.ts?)`);
  return `http://${host}`;
}
const projectId = (): string => {
  const id = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!id?.startsWith("demo-")) throw new Error("projectId testów musi zaczynać się od demo-");
  return id;
};

async function expectOk(res: Response, what: string): Promise<Response> {
  if (!res.ok) throw new Error(`${what}: ${res.status} ${await res.text().catch(() => "")}`);
  return res;
}

export async function wipeFirestore(): Promise<void> {
  const base = emulator(process.env.FIRESTORE_EMULATOR_HOST, "FIRESTORE_EMULATOR_HOST");
  await expectOk(
    await fetch(`${base}/emulator/v1/projects/${projectId()}/databases/(default)/documents`, { method: "DELETE" }),
    "wipe Firestore",
  );
}

export async function wipeAuth(): Promise<void> {
  const base = emulator(process.env.FIREBASE_AUTH_EMULATOR_HOST, "FIREBASE_AUTH_EMULATOR_HOST");
  await expectOk(await fetch(`${base}/emulator/v1/projects/${projectId()}/accounts`, { method: "DELETE" }), "wipe Auth");
}

export async function wipeStorage(): Promise<void> {
  const base = emulator(process.env.FIREBASE_STORAGE_EMULATOR_HOST, "FIREBASE_STORAGE_EMULATOR_HOST");
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  let pageToken: string | undefined;
  do {
    const query = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : "";
    const list = await expectOk(await fetch(`${base}/storage/v1/b/${bucket}/o${query}`), "list Storage");
    const { items = [], nextPageToken } = (await list.json()) as { items?: { name: string }[]; nextPageToken?: string };
    for (const { name } of items) {
      await expectOk(
        await fetch(`${base}/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}`, { method: "DELETE" }),
        `delete Storage ${name}`,
      );
    }
    pageToken = nextPageToken;
  } while (pageToken);
}

/** Czyści wszystkie dane workera: Firestore, Auth, Storage, Redis. */
export async function wipeAll(): Promise<void> {
  await Promise.all([wipeFirestore(), wipeAuth(), wipeStorage(), flushRedis()]);
}

export interface EmulatorTokens {
  idToken: string;
  refreshToken: string;
}

const b64url = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Tokeny użytkownika w formacie emulatora Auth, dla projektu bieżącego workera.
 *
 * Emulator obsługuje endpointy logowania (signUp/signInWithPassword/signInWithCustomToken/securetoken) wyłącznie
 * dla swojego JEDNEGO projektu domyślnego (demo-kama-test), więc tokeny z jego REST nie przejdą weryfikacji
 * projektu workera (`aud`). Admin SDK w trybie emulatora nie sprawdza podpisu, więc mintujemy token niepodpisany
 * (alg none) z `aud` = projectId workera; użytkownik musi istnieć w projekcie workera (np. `adminAuth.createUser`),
 * bo `verifyIdToken(token, true)` odpytuje o niego emulator.
 */
export function mintEmulatorTokens(user: { uid: string; email: string }, options: { expired?: boolean } = {}): EmulatorTokens {
  const project = projectId();
  const now = Math.floor(Date.now() / 1000);
  const idToken = [
    b64url({ alg: "none", typ: "JWT" }),
    b64url({
      iss: `https://securetoken.google.com/${project}`,
      aud: project,
      sub: user.uid,
      user_id: user.uid,
      email: user.email,
      email_verified: false,
      // Nie wstecz: emulator ustawia validSince użytkownika na sekundę jego utworzenia, więc auth_time < now odrzuca świeżego użytkownika (id-token-revoked). Unieważnianie: `revokeSession`.
      auth_time: now,
      iat: options.expired ? now - 7200 : now,
      exp: options.expired ? now - 3600 : now + 3600,
      firebase: { identities: { email: [user.email] }, sign_in_provider: "password" },
    }),
    "",
  ].join(".");
  // Format refresh tokenu emulatora; jego endpoint odświeżania obsługuje jednak tylko projekt domyślny.
  const refreshToken = Buffer.from(
    JSON.stringify({ _AuthEmulatorRefreshToken: "DO NOT MODIFY", localId: user.uid, provider: "password", extraClaims: {}, projectId: project }),
  ).toString("base64");
  return { idToken, refreshToken };
}
