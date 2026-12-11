import { flushRedis } from "./redis";

/** Worker emulators are reached over their REST APIs, without the Admin SDK (safe to call before the app is imported). */
function emulator(host: string | undefined, name: string): string {
  if (!host) throw new Error(`${name} not set (is env/int.ts loaded?)`);
  return `http://${host}`;
}
const projectId = (): string => {
  const id = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!id?.startsWith("demo-"))
    throw new Error("the test projectId must start with demo-");
  return id;
};

async function expectOk(res: Response, what: string): Promise<Response> {
  if (!res.ok)
    throw new Error(
      `${what}: ${res.status} ${await res.text().catch(() => "")}`,
    );
  return res;
}

async function wipeFirestore(): Promise<void> {
  const base = emulator(
    process.env.FIRESTORE_EMULATOR_HOST,
    "FIRESTORE_EMULATOR_HOST",
  );
  await expectOk(
    await fetch(
      `${base}/emulator/v1/projects/${projectId()}/databases/(default)/documents`,
      { method: "DELETE" },
    ),
    "wipe Firestore",
  );
}

async function wipeAuth(): Promise<void> {
  const base = emulator(
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
    "FIREBASE_AUTH_EMULATOR_HOST",
  );
  await expectOk(
    await fetch(`${base}/emulator/v1/projects/${projectId()}/accounts`, {
      method: "DELETE",
    }),
    "wipe Auth",
  );
}

async function wipeStorage(): Promise<void> {
  const base = emulator(
    process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    "FIREBASE_STORAGE_EMULATOR_HOST",
  );
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  let pageToken: string | undefined;
  do {
    const query = pageToken
      ? `?pageToken=${encodeURIComponent(pageToken)}`
      : "";
    const list = await expectOk(
      await fetch(`${base}/storage/v1/b/${bucket}/o${query}`),
      "list Storage",
    );
    const { items = [], nextPageToken } = (await list.json()) as {
      items?: { name: string }[];
      nextPageToken?: string;
    };
    for (const { name } of items) {
      await expectOk(
        await fetch(
          `${base}/storage/v1/b/${bucket}/o/${encodeURIComponent(name)}`,
          { method: "DELETE" },
        ),
        `delete Storage ${name}`,
      );
    }
    pageToken = nextPageToken;
  } while (pageToken);
}

/** Clears all worker data: Firestore, Auth, Storage, Redis. */
export async function wipeAll(): Promise<void> {
  await Promise.all([wipeFirestore(), wipeAuth(), wipeStorage(), flushRedis()]);
}

export interface EmulatorTokens {
  idToken: string;
  refreshToken: string;
}

const b64url = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * User tokens in the Auth emulator format, for the current worker's project.
 *
 * The emulator serves its login and refresh endpoints only for its single default project, so tokens from its REST API
 * fail the `aud` check of the worker project. The Admin SDK does not verify signatures in emulator mode, so we mint an
 * unsigned token (alg none) with `aud` = the worker project. The user must exist in that project (`adminAuth.createUser`):
 * `verifyIdToken(token, true)` asks the emulator about them.
 */
export function mintEmulatorTokens(
  user: { uid: string; email: string },
  options: { expired?: boolean } = {},
): EmulatorTokens {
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
      // Not in the past: the emulator sets validSince to the user's creation second, so auth_time < now would reject a fresh user. See `revokeSession`.
      auth_time: now,
      iat: options.expired ? now - 7200 : now,
      exp: options.expired ? now - 3600 : now + 3600,
      firebase: {
        identities: { email: [user.email] },
        sign_in_provider: "password",
      },
    }),
    "",
  ].join(".");
  // Emulator refresh token format.
  const refreshToken = Buffer.from(
    JSON.stringify({
      _AuthEmulatorRefreshToken: "DO NOT MODIFY",
      localId: user.uid,
      provider: "password",
      extraClaims: {},
      projectId: project,
    }),
  ).toString("base64");
  return { idToken, refreshToken };
}
