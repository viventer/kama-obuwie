/**
 * Dzierżawa access tokenu AL1 (T4 = B). Nie zapisuje refresh tokenu.
 *
 *   node --import tsx scripts/test/allegro-token-lease.ts --target emulator|firestore --database <id>
 *
 * Odświeżenie (tylko gdy token wygasł) idzie przez getAllegroUserAccessTokens do bazy (default)
 * projektu dev. Ten proces NIE ustawia FIRESTORE_EMULATOR_HOST. Redis to lokalny SRH
 * (127.0.0.1:20905), baza slotu TEST_SLOT i workera 0. Do celu trafia wyłącznie
 * AL1.accessToken + AL1.expiresAt, zapisywane w osobnym procesie.
 * Gdy token jeszcze żyje, ale zostało mu < 45 min, proces kończy się komunikatem
 * „spróbuj po HH:MM” i nic nie rotuje.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isAxiosError } from "axios";
import { DEV_FIREBASE_PROJECT_IDS } from "../../lib/devStackGuard";
import { srhToken } from "../../tests/infra/srh-tokens.gen";

const MIN_TTL_SECONDS = 45 * 60;
const EMULATOR_HOST = "127.0.0.1:20901";
const REDIS_URL = "http://127.0.0.1:20905";

/** Klucze, które loader sandboxu może wziąć z .env.dev. Firebase i Upstash nigdy. */
export const SANDBOX_KEY_RULES: readonly RegExp[] = [
  /^AL1_/,
  /^ALLEGRO_/,
  /^NEXT_PUBLIC_ALLEGRO_/,
  /^P24_/,
  /^NEXT_PUBLIC_P24_/,
  /^INPOST_/,
  /^NEXT_PUBLIC_INPOST_/,
  /^RESEND_API_KEY$/,
  /^GOOGLE_MERCHANT_/,
];

const REFRESH_KEYS = [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "FIREBASE_PRIVATE_KEY",
  "AL1_CLIENT_ID",
  "AL1_CLIENT_SECRET",
  "NEXT_PUBLIC_ALLEGRO_BASE_URL",
  "ALLEGRO_USER_AGENT",
] as const;

type Target = "emulator" | "firestore";
type Lease = { accessToken: string; expiresAt: number };

export function devEnvFilePath(): string {
  if (process.env.KAMA_DEV_ENV_FILE) return process.env.KAMA_DEV_ENV_FILE;
  const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    encoding: "utf8",
  }).trim();
  return `${dirname(common)}/.env.dev`;
}

function unquote(raw: string): string {
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    return raw.slice(1, -1).replace(/\\(.)/g, (_, ch: string) => (ch === "n" ? "\n" : ch === "r" ? "\r" : ch === "t" ? "\t" : ch));
  }
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1);
  return raw;
}

export function parseEnvFile(text: string): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const body = trimmed.startsWith("export ") ? trimmed.slice(7) : trimmed;
    const eq = body.indexOf("=");
    if (eq <= 0) continue;
    entries[body.slice(0, eq).trim()] = unquote(body.slice(eq + 1));
  }
  return entries;
}

/** Niepuste klucze z allowlisty. Puste (brak GMC, INPOST_GEOWIDGET) zostają nieustawione. */
export function readAllowlistedDevEnv(): Record<string, string> {
  const all = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  const picked: Record<string, string> = {};
  for (const [key, value] of Object.entries(all)) {
    if (!value) continue;
    if (SANDBOX_KEY_RULES.some((rule) => rule.test(key))) picked[key] = value;
  }
  return picked;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function safeMessage(error: unknown): string {
  if (isAxiosError(error)) return `HTTP ${error.response?.status ?? "?"}`;
  if (!(error instanceof Error)) return "Error";
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|20905/.test(error.message)) return "lokalny Redis SRH jest niedostępny (127.0.0.1:20905)";
  if (error.message.startsWith("Brak ") || error.message.includes("nie jest skonfigurowane")) return error.message;
  if (error.message.length < 300 && !/Bearer |access_token|refresh_token|eyJ|private_key/i.test(error.message)) return error.message;
  return error.name;
}

function clock(unixSeconds: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Warsaw",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(unixSeconds * 1000));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function parseArgs(argv: string[]): { apply: boolean; target: Target; database: string } {
  let apply = false;
  let target: string | undefined;
  let database: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") apply = true;
    else if (arg === "--target") target = argv[++i];
    else if (arg === "--database") database = argv[++i];
    else fail(`Nieznany argument: ${arg}`);
  }
  if (target !== "emulator" && target !== "firestore") fail("Użycie: --target emulator|firestore --database <id>");
  if (!database) fail("Użycie: --database <id>");
  if (target === "emulator" && !/^demo-[a-z0-9-]+$/.test(database)) fail("--database emulatora musi pasować do ^demo-[a-z0-9-]+$");
  if (target === "firestore" && !/^e2e-[a-z0-9-]+$/.test(database)) {
    fail("--database Firestore musi być nazwaną bazą ^e2e-[a-z0-9-]+$ (nigdy (default))");
  }
  return { apply, target, database };
}

function clearInheritedTargets(): void {
  for (const name of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
    "FIRESTORE_DATABASE_ID",
    "GOOGLE_APPLICATION_CREDENTIALS",
    "UPSTASH_REDIS_URL",
    "UPSTASH_REDIS_TOKEN",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
  ]) {
    delete process.env[name];
  }
}

function useLocalRedis(): void {
  const slot = Number(process.env.TEST_SLOT);
  if (!Number.isInteger(slot) || slot < 0 || slot > 15) {
    fail("TEST_SLOT (0..15) jest wymagany: cache tokenu idzie do lokalnego SRH tego slotu (worker 0).");
  }
  process.env.UPSTASH_REDIS_URL = REDIS_URL;
  process.env.UPSTASH_REDIS_TOKEN = srhToken(slot, 0);
}

function loadRefreshCredentials(): void {
  const file = parseEnvFile(readFileSync(devEnvFilePath(), "utf8"));
  for (const key of REFRESH_KEYS) delete process.env[key];
  const missing = REFRESH_KEYS.filter((key) => !file[key]);
  if (missing.length > 0) fail(`W .env.dev brakuje kluczy do odświeżenia: ${missing.join(", ")}`);
  for (const key of REFRESH_KEYS) process.env[key] = file[key];
  if (!DEV_FIREBASE_PROJECT_IDS.includes(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "")) {
    fail("Odmowa: odświeżenie tylko wobec projektu Firebase dev.");
  }
}

function assertRefreshIsIsolated(): void {
  if (process.env.FIRESTORE_EMULATOR_HOST) fail("Odświeżenie przerwane: FIRESTORE_EMULATOR_HOST jest ustawione.");
  if (process.env.FIRESTORE_DATABASE_ID) fail("Odświeżenie przerwane: FIRESTORE_DATABASE_ID jest ustawione.");
  if (process.env.UPSTASH_REDIS_URL !== REDIS_URL) fail("Odświeżenie przerwane: Redis nie jest lokalnym SRH.");
}

async function currentLease(): Promise<Lease | "refresh" | "too-soon"> {
  const { adminDB } = await import("../../firebase/firebaseAdmin");
  const snapshot = await adminDB.collection("allegroAuthData").doc("tokens").get();
  const stored: unknown = snapshot.data()?.AL1;
  const record = stored && typeof stored === "object" ? (stored as { accessToken?: unknown; expiresAt?: unknown }) : {};
  const now = Math.floor(Date.now() / 1000);
  if (typeof record.accessToken !== "string" || typeof record.expiresAt !== "number" || record.expiresAt <= now) return "refresh";
  if (record.expiresAt - now < MIN_TTL_SECONDS) {
    console.error(`spróbuj po ${clock(record.expiresAt)}`);
    return "too-soon";
  }
  return { accessToken: record.accessToken, expiresAt: record.expiresAt };
}

async function refreshLease(): Promise<Lease> {
  const { getAllegroUserAccessTokens } = await import("../../server-actions/allegro/auth");
  const { allegroTokenState } = await import("../../server-actions/allegro/tokenCache");
  const tokens = await getAllegroUserAccessTokens();
  const expiresAt = allegroTokenState.tokens?.expiresAt;
  if (!tokens.AL1 || typeof expiresAt !== "number") fail("Odświeżenie nie zwróciło access tokenu AL1.");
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
      NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: `lease@${database}.iam.gserviceaccount.com`,
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${database}.appspot.com`,
      FIREBASE_PRIVATE_KEY: privateKey,
    };
  }
  return {
    ...base,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: process.env.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY,
  };
}

function writeThroughChild(target: Target, database: string, lease: Lease): void {
  const child = spawnSync(process.execPath, ["--import", "tsx", filePath(), "--apply", "--target", target, "--database", database], {
    cwd: repoRoot(),
    encoding: "utf8",
    input: JSON.stringify(lease),
    env: applyChildEnv(target, database),
  });
  if (child.status !== 0) fail((child.stderr || "Zapis dzierżawy nie powiódł się.").trim());
}

function repoRoot(): string {
  return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
}

function filePath(): string {
  return fileURLToPath(import.meta.url);
}

async function readStdinLease(): Promise<Lease> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Partial<Lease>;
  if (typeof parsed.accessToken !== "string" || parsed.accessToken.length < 20) fail("Zapis odrzucony: brak access tokenu.");
  if (typeof parsed.expiresAt !== "number" || !Number.isFinite(parsed.expiresAt)) fail("Zapis odrzucony: brak expiresAt.");
  return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
}

function containsRefreshToken(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value as Record<string, unknown>).some(([key, nested]) => key === "refreshToken" || containsRefreshToken(nested));
}

async function applyLease(target: Target, database: string): Promise<void> {
  const lease = await readStdinLease();
  const { cert, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) fail("Zapis odrzucony: brak danych Firebase.");
  if (target === "emulator" && process.env.FIRESTORE_EMULATOR_HOST !== EMULATOR_HOST) {
    fail("Zapis do emulatora wymaga FIRESTORE_EMULATOR_HOST.");
  }
  if (target === "firestore" && process.env.FIRESTORE_EMULATOR_HOST) {
    fail("Zapis do nazwanej bazy nie może iść przez emulator.");
  }
  const app = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  }, "lease-target");
  const db = target === "firestore" ? getFirestore(app, database) : getFirestore(app);
  const doc = db.collection("allegroAuthData").doc("tokens");
  const payload = { AL1: { accessToken: lease.accessToken, expiresAt: lease.expiresAt } };
  await doc.set(payload, { merge: true });
  let saved = (await doc.get()).data();
  const clean = (data: Record<string, unknown> | undefined) => {
    const keys = Object.keys((data?.AL1 ?? {}) as object).sort();
    return keys.join(",") === "accessToken,expiresAt" && !containsRefreshToken(data);
  };
  if (!clean(saved)) {
    await doc.set(payload);
    saved = (await doc.get()).data();
  }
  if (!clean(saved)) fail("Zapis dzierżawy zawierał inne pola niż accessToken i expiresAt.");
}

async function lease(target: Target, database: string): Promise<void> {
  clearInheritedTargets();
  loadRefreshCredentials();
  useLocalRedis();
  assertRefreshIsIsolated();
  const existing = await currentLease();
  if (existing === "too-soon") process.exit(1);
  assertRefreshIsIsolated();
  const next = existing === "refresh" ? await refreshLease() : existing;
  assertRefreshIsIsolated();
  writeThroughChild(target, database, next);
  console.log("dzierżawa AL1: zapisano access token");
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
    ["--conditions=react-server", ...process.execArgv, process.argv[1], ...process.argv.slice(2)],
    { stdio: "inherit", env: process.env },
  );
  process.exit(child.status ?? 1);
}

if (invokedDirectly()) {
  // Odświeżenie importuje akcje z "server-only". Bez tego warunku Node traktuje je jak Client Component.
  rerunAsServer();
  const args = parseArgs(process.argv.slice(2));
  const run = args.apply ? applyLease(args.target, args.database) : lease(args.target, args.database);
  run.catch((error: unknown) => fail(safeMessage(error)));
}
