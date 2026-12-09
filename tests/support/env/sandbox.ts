import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import { afterAll, beforeAll } from "vitest";
import { srhToken } from "../../infra/srh-tokens.gen";
import { readAllowlistedDevEnv } from "../../../scripts/test/allegro-token-lease";
import { assertNodeVersion, assertSandboxEnv, INT_ENV_ALLOWLIST } from "./guards";

assertNodeVersion();

/**
 * Env warstwy `sandbox`. Z .env.dev biorę tylko allowlistę kluczy sandboksów.
 * Firebase i Upstash są lokalne (emulator + SRH). Potem `assertSandboxEnv`,
 * które woła `assertDevStackIsIsolated` z DEV_STACK=1.
 *
 * projectId: demo-kama-s<slot>-sbx. Redis: worker 0 (srh-tokens.gen.ts), wspólny dla plików.
 * Dzierżawa tokenu jest po wipe, inaczej czyszczenie emulatora skasowałoby access token.
 * Pliki projektów sandbox dzielą jeden projekt emulatora, więc biorą blokadę na slot.
 */
const slot = Number(process.env.TEST_SLOT);
if (!Number.isInteger(slot) || slot < 0 || slot > 15) {
  throw new Error("TEST_SLOT (0..15) nie ustawiony. Uruchamiaj przez `npm run test:sandbox` (scripts/test/run.sh).");
}

const projectId = `demo-kama-s${slot}-sbx`;
const keep = [...INT_ENV_ALLOWLIST, "KAMA_DEV_ENV_FILE"];
for (const name of Object.keys(process.env)) {
  if (!keep.some((rule) => (typeof rule === "string" ? rule === name : rule.test(name)))) delete process.env[name];
}

for (const [key, value] of Object.entries(readAllowlistedDevEnv())) process.env[key] = value;

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

Object.assign(process.env, {
  NODE_ENV: "test",
  NEXT_PUBLIC_NODE_ENV: "test",
  DEV_STACK: "1",
  GCLOUD_PROJECT: projectId,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${projectId}.appspot.com`,
  NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: `test@${projectId}.iam.gserviceaccount.com`,
  NEXT_PUBLIC_FIREBASE_API_KEY: "sandbox-dummy-api-key",
  FIREBASE_PRIVATE_KEY: privateKey,
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:20901",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:20902",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:20903",
  UPSTASH_REDIS_URL: "http://127.0.0.1:20905",
  UPSTASH_REDIS_TOKEN: srhToken(slot, 0),
  QSTASH_URL: "http://127.0.0.1:20906",
  QSTASH_TOKEN: "eyJVc2VySUQiOiJkZWZhdWx0VXNlciIsIlBhc3N3b3JkIjoiZGVmYXVsdFBhc3N3b3JkIn0=",
  QSTASH_CURRENT_SIGNING_KEY: "sig_7kYjw48mhY7kAjqNGcy6cr29RJ6r",
  QSTASH_NEXT_SIGNING_KEY: "sig_5ZB6DVzB1wjE8S6rZ7eenA8Pdnhs",
  NEXT_PUBLIC_BASE_URL: "http://127.0.0.1:9",
  INTERNAL_BASE_URL: "http://127.0.0.1:9",
});

assertSandboxEnv();

const lockPath = `${process.env.XDG_RUNTIME_DIR ?? "/tmp"}/kama-sandbox-s${slot}.lock`;
let lockDepth = 0;

function ownerPid(): number | undefined {
  try {
    const pid = Number(readFileSync(lockPath, "utf8"));
    return Number.isInteger(pid) && pid > 0 ? pid : undefined;
  } catch {
    return undefined;
  }
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireSandboxLock(): void {
  if (lockDepth > 0) {
    lockDepth += 1;
    return;
  }
  const deadline = Date.now() + 170_000;
  for (;;) {
    try {
      const fd = openSync(lockPath, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      lockDepth = 1;
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const owner = ownerPid();
      if (owner === undefined || !pidAlive(owner)) {
        try {
          unlinkSync(lockPath);
        } catch {
          // drugi proces zdążył przejąć plik
        }
        continue;
      }
      if (Date.now() > deadline) throw new Error("Nie udało się uzyskać blokady sandboxu tego slotu.");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }
}

function releaseSandboxLock(): void {
  if (lockDepth === 0) return;
  lockDepth -= 1;
  if (lockDepth > 0) return;
  if (ownerPid() === process.pid) {
    try {
      unlinkSync(lockPath);
    } catch {
      // plik już zdjęty
    }
  }
}

function leaseAllegroToken(): void {
  const env = { ...process.env };
  for (const name of [
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
    "FIRESTORE_DATABASE_ID",
  ]) {
    delete env[name];
  }
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/test/allegro-token-lease.ts", "--target", "emulator", "--database", projectId],
    { encoding: "utf8", env, cwd: process.cwd() },
  );
  if (result.status !== 0) {
    const detail = (result.stderr || "").trim() || `kod ${result.status ?? "brak"}`;
    throw new Error(`Dzierżawa tokenu Allegro nie powiodła się: ${detail}`);
  }
}

beforeAll(async () => {
  acquireSandboxLock();
  try {
    const { wipeAll } = await import("../firebase");
    await wipeAll();
    leaseAllegroToken();
  } catch (error) {
    releaseSandboxLock();
    throw error;
  }
});

afterAll(async () => {
  try {
    const { wipeAll } = await import("../firebase");
    await wipeAll();
  } finally {
    releaseSandboxLock();
  }
});
