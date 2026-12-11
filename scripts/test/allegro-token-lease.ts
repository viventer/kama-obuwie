/**
 * Leases the AL1 access token (T4 = B). Never copies the refresh token.
 *
 *   node --import tsx scripts/test/allegro-token-lease.ts --target emulator|firestore --database <id>
 *
 * A refresh (only when the token has expired) goes through getAllegroUserAccessTokens against
 * the (default) database of the dev project. This process does NOT set FIRESTORE_EMULATOR_HOST.
 * Redis is the local SRH (127.0.0.1:20905), database of slot TEST_SLOT and worker 0. Only
 * AL1.accessToken + AL1.expiresAt reach the target, written by a separate process.
 * When the token is still valid but has < 45 min left, the process exits with
 * "try again after HH:MM" and rotates nothing.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { isAxiosError } from "axios";
import { DEV_FIREBASE_PROJECT_IDS } from "../../src/lib/devStackGuard";
import { srhToken } from "../../tests/infra/srh-tokens.gen";

const MIN_TTL_SECONDS = 45 * 60;
const EMULATOR_HOST = "127.0.0.1:20901";
const REDIS_URL = "http://127.0.0.1:20905";

/** Keys the sandbox loader may take from .env.dev. Never Firebase or Upstash. */
export const SANDBOX_KEY_RULES: readonly RegExp[] = [
  /^AL1_/,
  /^ALLEGRO_/,
  /^NEXT_PUBLIC_ALLEGRO_/,
  /^RESPONSIBLE_PERSON_NAME$/,
  /^P24_/,
  /^NEXT_PUBLIC_P24_/,
  /^INPOST_/,
  /^NEXT_PUBLIC_INPOST_/,
  /^RESEND_API_KEY$/,
  /^GOOGLE_MERCHANT_/,
];

const REFRESH_KEYS = [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "FIREBASE_CLIENT_EMAIL",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "FIREBASE_PRIVATE_KEY",
  // The whole allegro group of src/server/env.ts is validated on first use.
  "AL1_CLIENT_ID",
  "AL1_CLIENT_SECRET",
  "AL1_LOGIN",
  "ALLEGRO_CLIENT_ID",
  "ALLEGRO_CLIENT_SECRET",
  "ALLEGRO_USER_AGENT",
  "NEXT_PUBLIC_ALLEGRO_BASE_URL",
  "NEXT_PUBLIC_ALLEGRO_API_BASE_URL",
  "RESPONSIBLE_PERSON_NAME",
] as const;

type Target = "emulator" | "firestore";
type Lease = { accessToken: string; expiresAt: number };

export function devEnvFilePath(): string {
  if (process.env.KAMA_DEV_ENV_FILE) return process.env.KAMA_DEV_ENV_FILE;
  const common = execFileSync(
    "git",
    ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    {
      encoding: "utf8",
    },
  ).trim();
  return `${dirname(common)}/.env.dev`;
}

export function parseEnvFile(text: string): Record<string, string> {
  const entries = Object.fromEntries(
    Object.entries(parseEnv(text)).map(([key, value]) => [key, value ?? ""]),
  );
  // B22: .env.dev may still use the old name of the service account email.
  if (
    !entries.FIREBASE_CLIENT_EMAIL &&
    entries.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL
  )
    entries.FIREBASE_CLIENT_EMAIL = entries.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL;
  return entries;
}

/** Non-empty allowlisted keys. Empty ones (no GMC, INPOST_GEOWIDGET) stay unset. */
export function readAllowlistedDevEnv(): Record<string, string> {
  const all = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  return Object.fromEntries(
    Object.entries(all).filter(
      ([key, value]) =>
        value && SANDBOX_KEY_RULES.some((rule) => rule.test(key)),
    ),
  );
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function safeMessage(error: unknown): string {
  if (isAxiosError(error)) return `HTTP ${error.response?.status ?? "?"}`;
  if (!(error instanceof Error)) return "Error";
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|20905/.test(error.message))
    return "the local Redis SRH is unavailable (127.0.0.1:20905)";
  if (
    /^(Brak|Missing) |nie jest skonfigurowane|not configured/.test(
      error.message,
    )
  )
    return error.message;
  if (
    error.message.length < 300 &&
    !/Bearer |access_token|refresh_token|eyJ|private_key/i.test(error.message)
  )
    return error.message;
  return error.name;
}

function clock(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("en-GB", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function parseArgs(argv: string[]): {
  apply: boolean;
  target: Target;
  database: string;
} {
  let apply = false;
  let target: string | undefined;
  let database: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") apply = true;
    else if (arg === "--target") target = argv[++i];
    else if (arg === "--database") database = argv[++i];
    else fail(`Unknown argument: ${arg}`);
  }
  if (target !== "emulator" && target !== "firestore")
    fail("Usage: --target emulator|firestore --database <id>");
  if (!database) fail("Usage: --database <id>");
  if (target === "emulator" && !/^demo-[a-z0-9-]+$/.test(database))
    fail("--database for the emulator must match ^demo-[a-z0-9-]+$");
  if (target === "firestore" && !/^e2e-[a-z0-9-]+$/.test(database)) {
    fail(
      "--database for Firestore must be a named database ^e2e-[a-z0-9-]+$ (never (default))",
    );
  }
  return { apply, target, database };
}

const INHERITED_TARGET_VARS = [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
  "FIRESTORE_DATABASE_ID",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "UPSTASH_REDIS_URL",
  "UPSTASH_REDIS_TOKEN",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
];

function useLocalRedis(): void {
  const slot = Number(process.env.TEST_SLOT);
  if (!Number.isInteger(slot) || slot < 0 || slot > 15) {
    fail(
      "TEST_SLOT (0..15) is required: the token cache goes to the local SRH of this slot (worker 0).",
    );
  }
  process.env.UPSTASH_REDIS_URL = REDIS_URL;
  process.env.UPSTASH_REDIS_TOKEN = srhToken(slot, 0);
}

function loadRefreshCredentials(): void {
  const file = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  for (const key of REFRESH_KEYS) delete process.env[key];
  const missing = REFRESH_KEYS.filter((key) => !file[key]);
  if (missing.length > 0)
    fail(`.env.dev lacks keys needed for the refresh: ${missing.join(", ")}`);
  for (const key of REFRESH_KEYS) process.env[key] = file[key];
  if (
    !DEV_FIREBASE_PROJECT_IDS.includes(
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    )
  ) {
    fail("Refused: refresh only against the Firebase dev project.");
  }
}

function assertRefreshIsIsolated(): void {
  if (process.env.FIRESTORE_EMULATOR_HOST)
    fail("Refresh aborted: FIRESTORE_EMULATOR_HOST is set.");
  if (process.env.FIRESTORE_DATABASE_ID)
    fail("Refresh aborted: FIRESTORE_DATABASE_ID is set.");
  if (process.env.UPSTASH_REDIS_URL !== REDIS_URL)
    fail("Refresh aborted: Redis is not the local SRH.");
}

async function currentLease(): Promise<Lease | "refresh" | "too-soon"> {
  const { adminDB } = await import("../../src/firebase/firebaseAdmin");
  const snapshot = await adminDB
    .collection("allegroAuthData")
    .doc("tokens")
    .get();
  const stored: unknown = snapshot.data()?.AL1;
  const record =
    stored && typeof stored === "object"
      ? (stored as { accessToken?: unknown; expiresAt?: unknown })
      : {};
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof record.accessToken !== "string" ||
    typeof record.expiresAt !== "number" ||
    record.expiresAt <= now
  )
    return "refresh";
  if (record.expiresAt - now < MIN_TTL_SECONDS) {
    console.error(`try again after ${clock(record.expiresAt)}`);
    return "too-soon";
  }
  return { accessToken: record.accessToken, expiresAt: record.expiresAt };
}

async function refreshLease(): Promise<Lease> {
  const { getAllegroUserAccessTokens } = await import(
    "../../src/server-actions/allegro/auth"
  );
  const { allegroTokenState } = await import(
    "../../src/server-actions/allegro/tokenCache"
  );
  const tokens = await getAllegroUserAccessTokens();
  const expiresAt = allegroTokenState.tokens?.expiresAt;
  if (!tokens.AL1 || typeof expiresAt !== "number")
    fail("The refresh returned no AL1 access token.");
  return { accessToken: tokens.AL1, expiresAt };
}

function applyChildEnv(target: Target, database: string): NodeJS.ProcessEnv {
  const base: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: "test",
    TEST_SLOT: process.env.TEST_SLOT,
  };
  if (target === "emulator") {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    return {
      ...base,
      FIRESTORE_EMULATOR_HOST: EMULATOR_HOST,
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: database,
      FIREBASE_CLIENT_EMAIL: `lease@${database}.iam.gserviceaccount.com`,
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${database}.appspot.com`,
      FIREBASE_PRIVATE_KEY: privateKey,
    };
  }
  return {
    ...base,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL: process.env.FIREBASE_CLIENT_EMAIL,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY,
  };
}

function writeThroughChild(
  target: Target,
  database: string,
  lease: Lease,
): void {
  const cwd = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  }).trim();
  const script = fileURLToPath(import.meta.url);
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      script,
      "--apply",
      "--target",
      target,
      "--database",
      database,
    ],
    {
      cwd,
      encoding: "utf8",
      input: JSON.stringify(lease),
      env: applyChildEnv(target, database),
    },
  );
  if (child.status !== 0)
    fail((child.stderr || "Writing the lease failed.").trim());
}

async function readStdinLease(): Promise<Lease> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const parsed = JSON.parse(
    Buffer.concat(chunks).toString("utf8"),
  ) as Partial<Lease>;
  if (typeof parsed.accessToken !== "string" || parsed.accessToken.length < 20)
    fail("Write rejected: no access token.");
  if (
    typeof parsed.expiresAt !== "number" ||
    !Number.isFinite(parsed.expiresAt)
  )
    fail("Write rejected: no expiresAt.");
  return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
}

function containsRefreshToken(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value as Record<string, unknown>).some(
    ([key, nested]) => key === "refreshToken" || containsRefreshToken(nested),
  );
}

async function applyLease(target: Target, database: string): Promise<void> {
  const lease = await readStdinLease();
  const { cert, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey)
    fail("Write rejected: Firebase credentials are missing.");
  if (
    target === "emulator" &&
    process.env.FIRESTORE_EMULATOR_HOST !== EMULATOR_HOST
  ) {
    fail("Writing to the emulator requires FIRESTORE_EMULATOR_HOST.");
  }
  if (target === "firestore" && process.env.FIRESTORE_EMULATOR_HOST) {
    fail("Writing to a named database must not go through the emulator.");
  }
  const app = initializeApp(
    {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    },
    "lease-target",
  );
  const db =
    target === "firestore" ? getFirestore(app, database) : getFirestore(app);
  const doc = db.collection("allegroAuthData").doc("tokens");
  const payload = {
    AL1: { accessToken: lease.accessToken, expiresAt: lease.expiresAt },
  };
  const isClean = (data: Record<string, unknown> | undefined) =>
    Object.keys((data?.AL1 ?? {}) as object)
      .sort()
      .join(",") === "accessToken,expiresAt" && !containsRefreshToken(data);
  await doc.set(payload, { merge: true });
  if (!isClean((await doc.get()).data())) await doc.set(payload);
  if (!isClean((await doc.get()).data()))
    fail("The written lease had fields other than accessToken and expiresAt.");
}

async function lease(target: Target, database: string): Promise<void> {
  for (const name of INHERITED_TARGET_VARS) delete process.env[name];
  loadRefreshCredentials();
  useLocalRedis();
  assertRefreshIsIsolated();
  const existing = await currentLease();
  if (existing === "too-soon") process.exit(1);
  const next = existing === "refresh" ? await refreshLease() : existing;
  writeThroughChild(target, database, next);
  console.log("AL1 lease: access token written");
}

function invokedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(resolve(entry)).href;
}

function rerunAsServer(): void {
  if (process.execArgv.includes("--conditions=react-server")) return;
  const child = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      ...process.execArgv,
      process.argv[1],
      ...process.argv.slice(2),
    ],
    { stdio: "inherit", env: process.env },
  );
  process.exit(child.status ?? 1);
}

if (invokedDirectly()) {
  // The refresh imports "server-only" actions. Without this condition Node treats them as Client Components.
  rerunAsServer();
  const args = parseArgs(process.argv.slice(2));
  const run = args.apply
    ? applyLease(args.target, args.database)
    : lease(args.target, args.database);
  run.catch((error: unknown) => fail(safeMessage(error)));
}
